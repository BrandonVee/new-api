package providerplugin

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/BrandonVee/ai-gateway/pkg/jsplugin"
	"github.com/BrandonVee/ai-gateway/relaykit/dto"
	"github.com/BrandonVee/ai-gateway/service"
)

func FetchModelList(plugin *jsplugin.LoadedPlugin, route jsplugin.ProviderRoute, baseURL, key string, setting dto.ChannelSettings) ([]byte, error) {
	target, err := upstreamURL(baseURL, route.UpstreamPath)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Accept", "application/json")
	client, err := service.GetHttpClientWithProxySettings(setting.Proxy, setting)
	if err != nil {
		return nil, err
	}
	limitedClient := *client
	limitedClient.CheckRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}
	resp, err := limitedClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("model list upstream returned HTTP %d", resp.StatusCode)
	}
	const limit = 1 << 20
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, err
	}
	if len(body) > limit {
		return nil, errors.New("provider model list exceeds the response size limit")
	}
	adaptor := Adaptor{plugin: plugin, route: route}
	result, err := adaptor.convertResponse(ctx, baseURL, resp, body)
	if err != nil {
		return nil, err
	}
	if result.Error != nil {
		return nil, errors.New(result.Error.Message)
	}
	return result.payload()
}
