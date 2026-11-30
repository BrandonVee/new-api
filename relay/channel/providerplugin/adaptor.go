package providerplugin

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/pkg/jsplugin"
	"github.com/BrandonVee/ai-gateway/relay/channel"
	"github.com/BrandonVee/ai-gateway/relay/channel/claude"
	"github.com/BrandonVee/ai-gateway/relay/channel/openai"
	relaycommon "github.com/BrandonVee/ai-gateway/relay/common"
	"github.com/BrandonVee/ai-gateway/relaykit/dto"
	"github.com/BrandonVee/ai-gateway/relaykit/types"
	"github.com/gin-gonic/gin"
	"github.com/tidwall/sjson"
	"golang.org/x/net/http/httpguts"
)

type Adaptor struct {
	openai.Adaptor
	plugin       *jsplugin.LoadedPlugin
	route        jsplugin.ProviderRoute
	upstreamPath string
	contentType  string
	headers      map[string]string
	state        json.RawMessage
}

type convertedRequest struct {
	Path    string            `json:"path"`
	Method  string            `json:"method"`
	Body    json.RawMessage   `json:"body"`
	Form    *convertedForm    `json:"form"`
	Headers map[string]string `json:"headers"`
	Stream  bool              `json:"stream"`
	State   json.RawMessage   `json:"state"`
}

type convertedError struct {
	Status  int    `json:"status"`
	Message string `json:"message"`
}

type convertedResponse struct {
	Body        json.RawMessage `json:"body"`
	BodyBase64  string          `json:"bodyBase64"`
	ContentType string          `json:"contentType"`
	Error       *convertedError `json:"error"`
}

func (a *Adaptor) Init(info *relaycommon.RelayInfo) {
	a.Adaptor.Init(info)
	plugin, ok := jsplugin.DefaultRegistry.Get(info.ChannelSetting.TaskPluginKey)
	if !ok {
		return
	}
	path, _, _ := strings.Cut(info.RequestURLPath, "?")
	route, ok := plugin.Meta.RelayRoute(path)
	if !ok {
		return
	}
	a.plugin = plugin
	a.route = route
	a.upstreamPath = route.UpstreamPath
	// Keep vendor-specific fields on the native text routes.
	if route.Converter != jsplugin.ProviderConverter {
		info.ChannelSetting.PassThroughBodyEnabled = true
	}
}

func (a *Adaptor) GetRequestURL(info *relaycommon.RelayInfo) (string, error) {
	if a.plugin == nil || !jsplugin.ProviderUpstreamPath(a.upstreamPath) {
		return "", errors.New("provider plugin does not serve this endpoint")
	}
	return upstreamURL(info.ChannelBaseUrl, a.upstreamPath)
}

func upstreamURL(baseURL, path string) (string, error) {
	base, err := url.Parse(baseURL)
	if err != nil || base.Hostname() == "" || base.User != nil || base.RawQuery != "" || base.Fragment != "" || (base.Scheme != "https" && base.Scheme != "http") {
		return "", errors.New("provider plugin requires an HTTP(S) channel Base URL")
	}
	base.Path = strings.TrimRight(base.Path, "/") + path
	base.RawPath = ""
	return base.String(), nil
}

func (a *Adaptor) SetupRequestHeader(c *gin.Context, header *http.Header, info *relaycommon.RelayInfo) error {
	channel.SetupApiRequestHeader(info, c, header)
	header.Set("Authorization", "Bearer "+info.ApiKey)
	if info.RelayFormat == types.RelayFormatClaude {
		version := c.Request.Header.Get("anthropic-version")
		if version == "" {
			version = "2023-06-01"
		}
		header.Set("anthropic-version", version)
		claude.CommonClaudeHeadersOperation(c, header, info)
	}
	for name, value := range a.headers {
		switch http.CanonicalHeaderKey(name) {
		case "Authorization", "Host", "Cookie", "Content-Length", "Transfer-Encoding", "Connection", "Proxy-Authorization":
			return fmt.Errorf("provider plugin cannot set header %q", name)
		}
		if !httpguts.ValidHeaderFieldName(name) || !httpguts.ValidHeaderFieldValue(value) {
			return errors.New("provider plugin returned an invalid header")
		}
		header.Set(name, value)
	}
	if a.contentType != "" {
		header.Set("Content-Type", a.contentType)
	}
	return nil
}

func (a *Adaptor) ConvertClaudeRequest(_ *gin.Context, _ *relaycommon.RelayInfo, request *dto.ClaudeRequest) (any, error) {
	return request, nil
}

func (a *Adaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (any, error) {
	if a.plugin == nil {
		return nil, types.NewError(errors.New("provider plugin does not serve this endpoint"), types.ErrorCodeInvalidRequest, types.ErrOptionWithSkipRetry())
	}
	if a.route.Converter == jsplugin.ProviderConverter {
		return channel.DoApiRequest(a, c, info, requestBody)
	}
	// Model mapping still applies when the original JSON goes upstream.
	if info.IsModelMapped && requestBody != nil {
		body, err := io.ReadAll(requestBody)
		if err != nil {
			return nil, err
		}
		body, err = sjson.SetBytes(body, "model", info.UpstreamModelName)
		if err != nil {
			return nil, err
		}
		requestBody = bytes.NewReader(body)
	}
	return channel.DoApiRequest(a, c, info, requestBody)
}

func (a *Adaptor) DoResponse(c *gin.Context, response *http.Response, info *relaycommon.RelayInfo) (any, *types.AiGatewayError) {
	if a.route.Converter == jsplugin.ProviderConverter {
		return a.audioResponse(c, response, info)
	}
	if info.RelayFormat == types.RelayFormatClaude {
		return (&claude.Adaptor{}).DoResponse(c, response, info)
	}
	return a.Adaptor.DoResponse(c, response, info)
}

func (a *Adaptor) GetChannelName() string {
	return "provider_plugin"
}

func (a *Adaptor) GetModelList() []string {
	if a.plugin != nil {
		return a.plugin.Meta.Models
	}
	return nil
}

func (a *Adaptor) hookContext(baseURL string) map[string]any {
	ctx := map[string]any{
		"baseUrl": baseURL,
		"path":    a.route.IncomingPath,
		"config":  a.plugin.Meta.DefaultChannelConfig(),
		"state":   nil,
	}
	if len(a.state) > 0 {
		ctx["state"] = jsplugin.RawJSON(a.state)
	}
	return ctx
}

func (a *Adaptor) convertResponse(ctx context.Context, baseURL string, response *http.Response, body []byte) (convertedResponse, error) {
	headers := make(map[string]string, len(response.Header))
	for name := range response.Header {
		headers[name] = response.Header.Get(name)
	}
	input := map[string]any{"status": response.StatusCode, "headers": headers}
	contentType := response.Header.Get("Content-Type")
	if strings.HasPrefix(contentType, "audio/") || strings.HasPrefix(contentType, "application/octet-stream") {
		input["bodyBase64"] = base64.StdEncoding.EncodeToString(body)
	} else {
		input["body"] = string(body)
	}
	var result convertedResponse
	err := a.plugin.Engine.CallJSONInto(ctx, &result, "convertResponse", a.hookContext(baseURL), input)
	return result, err
}

func (r convertedResponse) payload() ([]byte, error) {
	if r.BodyBase64 != "" {
		return base64.StdEncoding.DecodeString(r.BodyBase64)
	}
	if len(r.Body) == 0 {
		return nil, errors.New("provider plugin returned an empty response")
	}
	if r.Body[0] == '"' {
		var value string
		if err := common.Unmarshal(r.Body, &value); err != nil {
			return nil, err
		}
		return []byte(value), nil
	}
	return r.Body, nil
}
