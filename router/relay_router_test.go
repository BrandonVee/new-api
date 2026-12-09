package router

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/constant"
	"github.com/BrandonVee/ai-gateway/controller"
	"github.com/BrandonVee/ai-gateway/middleware"
	"github.com/BrandonVee/ai-gateway/model"
	relaycommon "github.com/BrandonVee/ai-gateway/relay/common"
	"github.com/BrandonVee/ai-gateway/relay/helper"
	"github.com/BrandonVee/ai-gateway/service"
	"github.com/BrandonVee/ai-gateway/setting/ratio_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRetiredPlaygroundEndpointReturnsNotFound(t *testing.T) {
	engine := gin.New()
	SetRelayRouter(engine)
	SetWebRouter(engine, WebAssets{IndexPage: []byte("dashboard")}, func(c *gin.Context) { c.Next() })

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/pg/chat/completions", strings.NewReader(`{"model":"gpt-4o-mini"}`))
	request.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(recorder, request)

	require.Equal(t, http.StatusNotFound, recorder.Code)
	assert.Contains(t, recorder.Body.String(), "Invalid URL")
	assert.Contains(t, recorder.Header().Get("Cache-Control"), "no-store")
}

func TestListModelsSupportsOpenAIAndGeminiAuthentication(t *testing.T) {
	setupRelayRouterTestDB(t, "")

	user := model.User{
		Username: "models-user",
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    100,
	}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{
		UserId:         user.Id,
		Key:            "modelstestkey",
		Status:         common.TokenStatusEnabled,
		ExpiredTime:    -1,
		UnlimitedQuota: true,
	}).Error)

	engine := gin.New()
	SetRelayRouter(engine)

	tests := []struct {
		name           string
		path           string
		headerName     string
		expectedObject string
		expectedField  string
	}{
		{
			name:           "OpenAI bearer token",
			path:           "/v1/models",
			headerName:     "Authorization",
			expectedObject: "list",
			expectedField:  "data",
		},
		{
			name:          "Gemini API key header",
			path:          "/v1/models",
			headerName:    "x-goog-api-key",
			expectedField: "models",
		},
		{
			name:          "Gemini API key query",
			path:          "/v1/models?key=modelstestkey",
			expectedField: "models",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			if test.headerName != "" {
				value := "modelstestkey"
				if test.headerName == "Authorization" {
					value = "Bearer " + value
				}
				request.Header.Set(test.headerName, value)
			}

			engine.ServeHTTP(recorder, request)

			require.Equal(t, http.StatusOK, recorder.Code)
			var payload map[string]any
			require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
			assert.Contains(t, payload, test.expectedField)
			assert.NotContains(t, payload, "error")
			if test.expectedObject != "" {
				assert.Equal(t, test.expectedObject, payload["object"])
			}
		})
	}
}

func TestMembershipPricingFollowsAccountAcrossKeys(t *testing.T) {
	for _, tc := range []struct{ name, env string }{
		{"sqlite", ""},
		{"mysql", "TEST_MYSQL_DSN"},
		{"postgres", "TEST_POSTGRES_DSN"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dsn := os.Getenv(tc.env)
			if tc.env != "" && dsn == "" {
				t.Skip(tc.env + " not configured")
			}
			setupRelayRouterTestDB(t, dsn)
			require.NoError(t, model.DB.AutoMigrate(&model.Channel{}, &model.Model{}, &model.Vendor{}, &model.Option{}, &model.Log{}))
			versionQuery := "SELECT VERSION()"
			if tc.name == "sqlite" {
				versionQuery = "SELECT sqlite_version()"
			}
			var databaseVersion string
			require.NoError(t, model.DB.Raw(versionQuery).Scan(&databaseVersion).Error)
			t.Logf("%s %s", tc.name, databaseVersion)
			database := model.DB
			model.DB = database.Begin()
			require.NoError(t, model.DB.Error)
			model.LOG_DB = model.DB
			t.Cleanup(func() {
				require.NoError(t, model.DB.Rollback().Error)
				model.DB = database
				model.LOG_DB = database
			})

			previousRatios := ratio_setting.GroupRatio2JSONString()
			previousModelRatios := ratio_setting.ModelRatio2JSONString()
			previousQuotaPerUnit := common.QuotaPerUnit
			ratioEnabled := ratio_setting.MembershipLevelsEnabled()
			previousOptions := common.OptionMap
			common.OptionMap = make(map[string]string)
			t.Cleanup(func() {
				common.OptionMap = previousOptions
				ratio_setting.SetMembershipLevelsEnabled(ratioEnabled)
				require.NoError(t, ratio_setting.SetMembershipSpendThresholds("{}"))
				common.QuotaPerUnit = previousQuotaPerUnit
				require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(previousRatios))
				require.NoError(t, ratio_setting.UpdateModelRatioByJSONString(previousModelRatios))
				model.InvalidatePricingCache()
			})
			require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(`{"default":1}`))
			require.NoError(t, ratio_setting.UpdateModelRatioByJSONString(`{"gpt-4o":1,"gpt-4o-mini":1}`))
			require.NoError(t, model.UpdateOption("MembershipLevelsEnabled", "true"))
			common.QuotaPerUnit = 500
			require.NoError(t, model.UpdateOption("GroupRatio", `{"default":1,"vip":0.55,"svip":0.25}`))
			require.Error(t, model.UpdateOption("MembershipSpendThresholds", `{"vip":"1.00","svip":"1"}`))
			require.NoError(t, model.UpdateOption("MembershipSpendThresholds", `{"vip":"0.01","svip":"0.02"}`))
			require.Error(t, model.UpdateOption("GroupRatio", `{"vip":0.55}`))
			var saved model.Option
			require.NoError(t, model.DB.First(&saved, &model.Option{Key: "MembershipLevelsEnabled"}).Error)
			require.Equal(t, "true", saved.Value)

			const startingQuota = 100000
			user := model.User{
				Username: "membership-user", AffCode: "member", Status: common.UserStatusEnabled, Group: "vip",
				Quota: startingQuota, Setting: `{"billing_preference":"wallet_only"}`,
			}
			require.NoError(t, model.DB.Create(&user).Error)
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				assert.Equal(t, "/v1/chat/completions", r.URL.Path)
				w.Header().Set("Content-Type", "application/json")
				_, _ = fmt.Fprint(w, `{"id":"chatcmpl-membership","object":"chat.completion","model":"gpt-4o-mini","choices":[{"index":0,"message":{"role":"assistant","content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":0,"total_tokens":20}}`)
			}))
			t.Cleanup(upstream.Close)
			channel := model.Channel{
				Type: constant.ChannelTypeOpenAI, Name: "member channel", Group: "vip,svip", Models: "gpt-4o-mini", Status: common.ChannelStatusEnabled,
				BaseURL: &upstream.URL, Key: "membership-upstream-key",
			}
			require.NoError(t, channel.Insert())
			channel = model.Channel{
				Type: constant.ChannelTypeOpenAI, Name: "default channel", Group: "default", Models: "gpt-4o", Status: common.ChannelStatusEnabled,
			}
			require.NoError(t, channel.Insert())
			model.InvalidatePricingCache()

			for _, token := range []model.Token{
				{Key: "membershipdefaultkey", Group: "default", ExpiredTime: -1},
				{Key: "membershipautokey", Group: "auto", AutoGroups: `["default"]`, CrossGroupRetry: true, ExpiredTime: -1},
				{Key: "membershipexpiredkey", Group: "vip", ExpiredTime: 1},
				{Key: "membershiplimitedkey", Group: "auto", ModelLimitsEnabled: true, ModelLimits: "gpt-4o", ExpiredTime: -1},
			} {
				token.UserId = user.Id
				token.Status = common.TokenStatusEnabled
				token.UnlimitedQuota = true
				require.NoError(t, model.DB.Create(&token).Error)
			}

			engine := gin.New()
			service.InitHttpClient()
			SetRelayRouter(engine)
			engine.GET("/catalog-as-account", middleware.TokenAuth(), controller.GetPricing)
			engine.GET("/request-price", middleware.TokenAuth(), func(c *gin.Context) {
				info := &relaycommon.RelayInfo{UsingGroup: common.GetContextKeyString(c, constant.ContextKeyUsingGroup)}
				price := helper.HandleGroupRatio(c, info)
				c.JSON(http.StatusOK, gin.H{"level": info.UsingGroup, "ratio": price.GroupRatio})
			})
			request := func(path, key string) *httptest.ResponseRecorder {
				recorder := httptest.NewRecorder()
				req := httptest.NewRequest(http.MethodGet, path, nil)
				req.Header.Set("Authorization", "Bearer "+key)
				engine.ServeHTTP(recorder, req)
				return recorder
			}

			for _, key := range []string{"membershipdefaultkey", "membershipautokey"} {
				list := request("/v1/models", key)
				require.Equal(t, http.StatusOK, list.Code, list.Body.String())
				assert.Contains(t, list.Body.String(), `"id":"gpt-4o-mini"`)
				assert.NotContains(t, list.Body.String(), `"id":"gpt-4o"`)
				price := request("/request-price", key)
				require.Equal(t, http.StatusOK, price.Code, price.Body.String())
				assert.JSONEq(t, `{"level":"vip","ratio":0.55}`, price.Body.String())
			}
			catalog := request("/catalog-as-account", "membershipautokey")
			require.Equal(t, http.StatusOK, catalog.Code, catalog.Body.String())
			var payload struct {
				MembershipLevel struct {
					ID    string
					Ratio float64
				} `json:"membership_level"`
				Data []model.Pricing `json:"data"`
			}
			require.NoError(t, common.Unmarshal(catalog.Body.Bytes(), &payload))
			assert.Equal(t, "vip", payload.MembershipLevel.ID)
			assert.Equal(t, 0.55, payload.MembershipLevel.Ratio)
			require.Len(t, payload.Data, 1)
			assert.Equal(t, "gpt-4o-mini", payload.Data[0].ModelName)

			assert.Equal(t, http.StatusUnauthorized, request("/v1/models", "membershipexpiredkey").Code)
			assert.Contains(t, request("/v1/models/gpt-4o-mini", "membershiplimitedkey").Body.String(), `"model_not_found"`)

			completion := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/v1/chat/completions", strings.NewReader(`{"model":"gpt-4o-mini","messages":[{"role":"user","content":"hello"}]}`))
			req.Header.Set("Authorization", "Bearer membershipautokey")
			req.Header.Set("Content-Type", "application/json")
			engine.ServeHTTP(completion, req)
			require.Equal(t, http.StatusOK, completion.Code, completion.Body.String())
			assert.Contains(t, completion.Body.String(), "chatcmpl-membership")
			quota, err := model.GetUserQuota(user.Id, true)
			require.NoError(t, err)
			assert.Equal(t, startingQuota-11, quota, "20 tokens at a model ratio of 1 and a level ratio of 0.55")
			for _, key := range []string{"membershipdefaultkey", "membershipautokey"} {
				price := request("/request-price", key)
				require.Equal(t, http.StatusOK, price.Code, price.Body.String())
				assert.JSONEq(t, `{"level":"svip","ratio":0.25}`, price.Body.String())
			}
			catalog = request("/catalog-as-account", "membershipdefaultkey")
			require.Equal(t, http.StatusOK, catalog.Code, catalog.Body.String())
			require.NoError(t, common.Unmarshal(catalog.Body.Bytes(), &payload))
			assert.Equal(t, "svip", payload.MembershipLevel.ID)
			assert.Equal(t, 0.25, payload.MembershipLevel.Ratio)
			assert.Equal(t, "vip", user.Group, "upgrade leaves the assigned level available after subscription changes")
		})
	}
}

func setupRelayRouterTestDB(t *testing.T, dsn string) {
	t.Helper()

	gin.SetMode(gin.TestMode)
	originalIsMasterNode := common.IsMasterNode
	originalRedisEnabled := common.RedisEnabled
	originalSQLitePath := common.SQLitePath
	originalMainDatabaseType := common.MainDatabaseType()
	originalLogDatabaseType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	common.IsMasterNode = false
	common.RedisEnabled = false
	common.SQLitePath = fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	if dsn == "" {
		dsn = "local"
	}
	require.NoError(t, os.Setenv("SQL_DSN", dsn))
	require.NoError(t, model.InitDB())
	model.LOG_DB = model.DB
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.Token{}, &model.Ability{}))

	t.Cleanup(func() {
		if sqlDB, err := model.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
		common.IsMasterNode = originalIsMasterNode
		common.RedisEnabled = originalRedisEnabled
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDatabaseType, originalLogDatabaseType)
		if hadSQLDSN {
			require.NoError(t, os.Setenv("SQL_DSN", originalSQLDSN))
		} else {
			require.NoError(t, os.Unsetenv("SQL_DSN"))
		}
	})
}
