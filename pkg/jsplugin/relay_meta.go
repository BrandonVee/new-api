package jsplugin

import (
	"fmt"
	"maps"
	"net/url"
	"slices"
	"strings"

	"github.com/BrandonVee/ai-gateway/common"
)

const ProviderConverter = "plugin"

// ProviderRoute describes an ordinary HTTP endpoint served on a plugin channel.
type ProviderRoute struct {
	IncomingPath string `json:"incoming_path"`
	UpstreamPath string `json:"upstream_path"`
	Converter    string `json:"converter,omitempty"`
}

type ChannelConfigSchema struct {
	Type       string                        `json:"type"`
	Properties map[string]ChannelConfigField `json:"properties"`
}

type ChannelConfigField struct {
	Type        string          `json:"type"`
	Title       LocalizedText   `json:"title,omitempty"`
	Description LocalizedText   `json:"description,omitempty"`
	Enum        []string        `json:"enum,omitempty"`
	EnumTitles  []LocalizedText `json:"enumTitles,omitempty"`
	Default     *string         `json:"default,omitempty"`
	MinLength   int             `json:"minLength,omitempty"`
	MaxLength   int             `json:"maxLength,omitempty"`
}

func (m Meta) RelayRoute(path string) (ProviderRoute, bool) {
	for _, route := range m.Relay {
		if route.IncomingPath == path {
			return route, true
		}
	}
	return ProviderRoute{}, false
}

func (m Meta) DefaultChannelConfig() map[string]any {
	config := make(map[string]any)
	if m.ChannelConfig != nil {
		for name, field := range m.ChannelConfig.Properties {
			if field.Default != nil {
				config[name] = *field.Default
			}
		}
	}
	return config
}

// TaskModels drives task pricing and routing. A hybrid plugin also lists its
// ordinary relay models in Models so a channel can offer all of them.
func (m Meta) TaskModels() []string {
	if len(m.Relay) == 0 {
		return m.Models
	}
	models := make(map[string]struct{})
	for _, profile := range m.UsageProfiles {
		for _, model := range profile.Models {
			models[model] = struct{}{}
		}
	}
	for _, claim := range m.Protocols {
		if len(claim.Models) == 0 {
			return m.Models
		}
		for _, model := range claim.Models {
			models[model] = struct{}{}
		}
	}
	for _, route := range m.Routes {
		for _, model := range route.Models {
			models[model] = struct{}{}
		}
	}
	if len(models) == 0 {
		return m.Models
	}
	var taskModels []string
	for _, model := range m.Models {
		if _, ok := models[model]; ok {
			taskModels = append(taskModels, model)
		}
	}
	return taskModels
}

// ProviderUpstreamPath accepts a path on the configured channel's origin.
func ProviderUpstreamPath(path string) bool {
	if path == "" || path[0] != '/' || strings.HasPrefix(path, "//") || strings.ContainsAny(path, "\\?#%") {
		return false
	}
	parsed, err := url.Parse(path)
	return err == nil && !parsed.IsAbs() && parsed.Host == "" && parsed.Path == path
}

func decodeProviderMeta(object map[string]any, meta *Meta) error {
	var err error
	if meta.KeyHint, err = localizedTextMetaField(object, "keyHint", maxMetaDescriptionRunes); err != nil {
		return err
	}
	if value, exists := object["channelConfig"]; exists {
		if _, ok := value.(map[string]any); !ok {
			return fmt.Errorf("plugin meta channelConfig must be an object")
		}
		encoded, err := common.Marshal(value)
		if err != nil {
			return err
		}
		if err := common.Unmarshal(encoded, &meta.ChannelConfig); err != nil {
			return fmt.Errorf("plugin meta channelConfig: %w", err)
		}
	}
	if value, exists := object["relay"]; exists {
		list, ok := value.([]any)
		if !ok || len(list) == 0 {
			return fmt.Errorf("plugin meta relay must be a non-empty array")
		}
		for index, item := range list {
			raw, ok := item.(map[string]any)
			if !ok {
				return fmt.Errorf("plugin meta relay[%d] must be an object", index)
			}
			for field := range raw {
				if field != "incoming_path" && field != "upstream_path" && field != "converter" {
					return fmt.Errorf("plugin meta relay[%d] has unsupported field %q", index, field)
				}
			}
			var route ProviderRoute
			if route.IncomingPath, err = stringMetaField(raw, "incoming_path"); err != nil {
				return err
			}
			if route.UpstreamPath, err = stringMetaField(raw, "upstream_path"); err != nil {
				return err
			}
			if route.Converter, err = stringMetaField(raw, "converter"); err != nil {
				return err
			}
			meta.Relay = append(meta.Relay, route)
		}
	}
	return nil
}

func validateProviderMeta(meta Meta) error {
	if len(meta.Relay) > 0 && meta.Auth.Type == "oauth2_jwt" {
		return fmt.Errorf("plugin relay routes require a static channel key")
	}
	seen := make(map[string]bool, len(meta.Relay))
	for _, route := range meta.Relay {
		if seen[route.IncomingPath] || !ProviderUpstreamPath(route.UpstreamPath) {
			return fmt.Errorf("plugin meta relay has an invalid or duplicate route for %q", route.IncomingPath)
		}
		seen[route.IncomingPath] = true
		switch route.IncomingPath {
		case "/v1/chat/completions", "/v1/responses", "/v1/messages":
			if route.Converter != "" && route.Converter != "none" {
				return fmt.Errorf("plugin meta relay %s requires a native converter", route.IncomingPath)
			}
		case "/v1/audio/speech", "/v1/audio/transcriptions", "/v1/models":
			if route.Converter != ProviderConverter {
				return fmt.Errorf("plugin meta relay %s requires converter %q", route.IncomingPath, ProviderConverter)
			}
		default:
			return fmt.Errorf("plugin meta relay has unsupported incoming_path %q", route.IncomingPath)
		}
	}
	if meta.ChannelConfig != nil {
		if meta.ChannelConfig.Type != "object" || len(meta.ChannelConfig.Properties) > 32 {
			return fmt.Errorf("plugin meta channelConfig must be an object with at most 32 properties")
		}
		for name, field := range meta.ChannelConfig.Properties {
			if !memberNamePattern.MatchString(name) || field.Type != "string" {
				return fmt.Errorf("plugin meta channelConfig property %q must have a valid name and type string", name)
			}
			if field.MinLength < 0 || field.MaxLength < 0 || field.MaxLength > 0 && field.MinLength > field.MaxLength {
				return fmt.Errorf("plugin meta channelConfig property %q has invalid length bounds", name)
			}
			if field.Default != nil && len(field.Enum) > 0 && !slices.Contains(field.Enum, *field.Default) {
				return fmt.Errorf("plugin meta channelConfig property %q has a default outside its enum", name)
			}
		}
	}
	return nil
}

func cloneChannelConfig(schema *ChannelConfigSchema) *ChannelConfigSchema {
	if schema == nil {
		return nil
	}
	cloned := &ChannelConfigSchema{Type: schema.Type, Properties: make(map[string]ChannelConfigField, len(schema.Properties))}
	for name, field := range schema.Properties {
		field.Title = maps.Clone(field.Title)
		field.Description = maps.Clone(field.Description)
		field.Enum = slices.Clone(field.Enum)
		field.EnumTitles = slices.Clone(field.EnumTitles)
		for index, title := range field.EnumTitles {
			field.EnumTitles[index] = maps.Clone(title)
		}
		if field.Default != nil {
			value := *field.Default
			field.Default = &value
		}
		cloned.Properties[name] = field
	}
	return cloned
}
