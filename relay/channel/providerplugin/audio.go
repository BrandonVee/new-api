package providerplugin

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"slices"
	"strings"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/constant"
	"github.com/BrandonVee/ai-gateway/logger"
	"github.com/BrandonVee/ai-gateway/pkg/jsplugin"
	relaycommon "github.com/BrandonVee/ai-gateway/relay/common"
	"github.com/BrandonVee/ai-gateway/relay/helper"
	"github.com/BrandonVee/ai-gateway/relaykit/dto"
	"github.com/BrandonVee/ai-gateway/relaykit/types"
	"github.com/gin-gonic/gin"
)

type convertedForm struct {
	Fields map[string]json.RawMessage `json:"fields"`
	Files  []struct {
		Field string `json:"field"`
		From  string `json:"from"`
	} `json:"files"`
}

type convertedEvent struct {
	State       json.RawMessage `json:"state"`
	ContentType string          `json:"contentType"`
	Error       *convertedError `json:"error"`
	Events      []struct {
		Event string          `json:"event"`
		Data  json.RawMessage `json:"data"`
	} `json:"events"`
	Chunks []struct {
		BodyBase64 string `json:"bodyBase64"`
	} `json:"chunks"`
}

func (a *Adaptor) ConvertAudioRequest(c *gin.Context, info *relaycommon.RelayInfo, request dto.AudioRequest) (io.Reader, error) {
	if a.plugin == nil || a.route.Converter != jsplugin.ProviderConverter {
		return nil, errors.New("provider plugin does not serve this audio endpoint")
	}
	input := map[string]any{
		"path": a.route.IncomingPath, "model": info.UpstreamModelName, "stream": info.IsStream,
	}
	var files map[string]*multipart.FileHeader
	if a.route.IncomingPath == "/v1/audio/transcriptions" {
		form, err := common.ParseMultipartFormReusable(c)
		if err != nil {
			return nil, err
		}
		defer form.RemoveAll()
		fields := maps.Clone(form.Value)
		if fields == nil {
			fields = make(map[string][]string)
		}
		fields["model"] = []string{info.UpstreamModelName}
		files = make(map[string]*multipart.FileHeader)
		refs := make([]any, 0, len(form.File))
		for _, field := range slices.Sorted(maps.Keys(form.File)) {
			for index, file := range form.File[field] {
				ref := field
				if index != 0 {
					ref = fmt.Sprintf("%s#%d", field, index)
				}
				files[ref] = file
				refs = append(refs, map[string]any{
					"field": ref, "filename": file.Filename, "contentType": file.Header.Get("Content-Type"), "size": file.Size,
				})
			}
		}
		input["form"] = map[string]any{"fields": fields, "files": refs}
	} else {
		body, err := common.Marshal(request)
		if err != nil {
			return nil, err
		}
		input["body"] = jsplugin.RawJSON(body)
	}
	var converted convertedRequest
	if err := a.plugin.Engine.CallJSONInto(c.Request.Context(), &converted, "convertRequest", a.hookContext(info.ChannelBaseUrl), input); err != nil {
		return nil, err
	}
	if converted.Method != "" && converted.Method != c.Request.Method {
		return nil, errors.New("provider plugin cannot change the audio request method")
	}
	if converted.Path != "" {
		if !jsplugin.ProviderUpstreamPath(converted.Path) {
			return nil, errors.New("provider plugin returned an invalid upstream path")
		}
		a.upstreamPath = converted.Path
	}
	a.headers, a.state = converted.Headers, converted.State
	if converted.Stream {
		if a.headers == nil {
			a.headers = make(map[string]string)
		}
		a.headers["Accept"] = "text/event-stream"
	}
	if converted.Form != nil {
		body, contentType, err := converted.Form.encode(files)
		a.contentType = contentType
		return body, err
	}
	if len(converted.Body) == 0 {
		return nil, errors.New("provider plugin returned no audio request body")
	}
	a.contentType = "application/json"
	return bytes.NewReader(converted.Body), nil
}

func (form *convertedForm) encode(files map[string]*multipart.FileHeader) (*bytes.Reader, string, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for _, name := range slices.Sorted(maps.Keys(form.Fields)) {
		value := form.Fields[name]
		var values []string
		if len(value) > 0 && value[0] == '[' {
			if err := common.Unmarshal(value, &values); err != nil {
				return nil, "", err
			}
		} else {
			var field string
			if err := common.Unmarshal(value, &field); err != nil {
				return nil, "", err
			}
			values = []string{field}
		}
		for _, value := range values {
			if err := writer.WriteField(name, value); err != nil {
				return nil, "", err
			}
		}
	}
	limit := int64(max(constant.MaxRequestBodyMB, 1)) << 20
	for _, ref := range form.Files {
		file := files[ref.From]
		if file == nil || body.Len() > int(limit) || file.Size > limit-int64(body.Len()) {
			return nil, "", errors.New("provider plugin returned an invalid upload reference")
		}
		header := textproto.MIMEHeader{}
		header.Set("Content-Disposition", mime.FormatMediaType("form-data", map[string]string{"name": ref.Field, "filename": file.Filename}))
		header.Set("Content-Type", file.Header.Get("Content-Type"))
		part, err := writer.CreatePart(header)
		if err != nil {
			return nil, "", err
		}
		reader, err := file.Open()
		if err != nil {
			return nil, "", err
		}
		_, err = io.Copy(part, reader)
		_ = reader.Close()
		if err != nil {
			return nil, "", err
		}
	}
	if err := writer.Close(); err != nil {
		return nil, "", err
	}
	if int64(body.Len()) > limit {
		return nil, "", errors.New("converted upload exceeds the request size limit")
	}
	return bytes.NewReader(body.Bytes()), writer.FormDataContentType(), nil
}

func (a *Adaptor) audioResponse(c *gin.Context, response *http.Response, info *relaycommon.RelayInfo) (*dto.Usage, *types.AiGatewayError) {
	defer response.Body.Close()
	tokens := info.GetEstimatePromptTokens()
	usage := &dto.Usage{PromptTokens: tokens, TotalTokens: tokens}
	mediaType, _, _ := mime.ParseMediaType(response.Header.Get("Content-Type"))
	if a.route.IncomingPath == "/v1/audio/speech" && mediaType == "text/event-stream" {
		return a.speechStream(c, response, info, usage)
	}
	limit := int64(max(constant.MaxFileDownloadMB, 1)) << 20
	body, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if err != nil || int64(len(body)) > limit {
		return nil, conversionError(http.StatusBadGateway, "could not read the provider response")
	}
	result, err := a.convertResponse(c.Request.Context(), info.ChannelBaseUrl, response, body)
	if err != nil {
		return nil, conversionError(http.StatusBadGateway, "provider plugin could not convert the upstream response")
	}
	if result.Error != nil {
		return nil, result.Error.relayError(info.ApiKey)
	}
	body, err = result.payload()
	if err != nil {
		return nil, conversionError(http.StatusBadGateway, "provider plugin returned an invalid response")
	}
	contentType := result.ContentType
	if contentType == "" {
		contentType = "application/json"
	}
	if a.route.IncomingPath == "/v1/audio/transcriptions" {
		var parsed struct {
			Usage struct {
				InputTokens float64 `json:"input_tokens"`
			} `json:"usage"`
		}
		if common.Unmarshal(body, &parsed) == nil && parsed.Usage.InputTokens > 0 {
			reported, clamp := common.QuotaRoundChecked(parsed.Usage.InputTokens)
			info.QuotaClamp = clamp
			usage.PromptTokens, usage.TotalTokens = reported, reported
		}
	}
	info.SetFirstResponseTime()
	c.Data(http.StatusOK, contentType, body)
	return usage, nil
}

func (a *Adaptor) speechStream(c *gin.Context, response *http.Response, info *relaycommon.RelayInfo, usage *dto.Usage) (*dto.Usage, *types.AiGatewayError) {
	info.DisablePing = true
	var failure *types.AiGatewayError
	written := false
	totalBytes := int64(0)
	limit := int64(max(constant.MaxFileDownloadMB, 1)) << 20
	helper.StreamScannerHandler(c, response, info, func(data string, stream *helper.StreamResult) {
		input := map[string]any{"data": data, "event": "message", "done": false}
		var result convertedEvent
		err := a.plugin.Engine.CallJSONInto(c.Request.Context(), &result, "convertStreamEvent", a.hookContext(info.ChannelBaseUrl), input)
		if err != nil {
			failure = conversionError(http.StatusBadGateway, "provider plugin could not convert an audio event")
			stream.Stop(err)
			return
		}
		if result.Error != nil {
			failure = result.Error.relayError(info.ApiKey)
			stream.Stop(errors.New("provider rejected the audio stream"))
			return
		}
		if len(result.State) > 0 {
			a.state = result.State
		}
		if info.IsStream {
			for _, event := range result.Events {
				payload, err := (convertedResponse{Body: event.Data}).payload()
				if err == nil && (strings.ContainsAny(event.Event, "\r\n") || bytes.ContainsAny(payload, "\r\n")) {
					err = errors.New("invalid audio event")
				}
				if err == nil && event.Event != "" {
					_, err = fmt.Fprintf(c.Writer, "event: %s\n", event.Event)
				}
				if err == nil {
					err = helper.StringData(c, string(payload))
				}
				if err != nil {
					stream.Stop(err)
					return
				}
				written = true
			}
			return
		}
		for _, chunk := range result.Chunks {
			part, err := base64.StdEncoding.DecodeString(chunk.BodyBase64)
			if err != nil || totalBytes+int64(len(part)) > limit {
				failure = conversionError(http.StatusBadGateway, "provider plugin returned an invalid or oversized audio stream")
				stream.Stop(errors.New("invalid converted audio"))
				return
			}
			if !written {
				header := c.Writer.Header()
				contentType := result.ContentType
				if contentType == "" {
					contentType = "application/octet-stream"
				}
				header.Set("Content-Type", contentType)
			}
			totalBytes += int64(len(part))
			if _, err := c.Writer.Write(part); err != nil {
				stream.Stop(err)
				return
			}
			written = true
			if err := helper.FlushWriter(c); err != nil {
				stream.Stop(err)
				return
			}
		}
	})
	if !written {
		c.Writer.Header().Del("Content-Type")
		c.Writer.Header().Del("Transfer-Encoding")
		if failure == nil {
			failure = conversionError(http.StatusBadGateway, "provider plugin returned no audio")
		}
		return nil, failure
	}
	if failure != nil {
		logger.LogWarn(c, "provider plugin audio stream ended before completion")
	}
	return usage, nil
}

func (e convertedError) relayError(key string) *types.AiGatewayError {
	message := e.Message
	if key != "" {
		message = strings.ReplaceAll(message, key, "[redacted]")
	}
	return conversionError(e.Status, message)
}

func conversionError(status int, message string) *types.AiGatewayError {
	if status < 400 || status > 599 {
		status = http.StatusBadGateway
	}
	return types.NewOpenAIError(errors.New(message), types.ErrorCodeBadResponse, status, types.ErrOptionWithSkipRetry())
}
