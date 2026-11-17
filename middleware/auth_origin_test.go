package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func runOriginGuardRequest(t *testing.T, origin, referer string) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.POST("/api/user/auth/refresh", SessionCookieOriginGuard(), func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})
	request := httptest.NewRequest(http.MethodPost, "https://panel.example.com/api/user/auth/refresh", nil)
	request.Host = "panel.example.com"
	request.Header.Set("Origin", origin)
	if origin == "" {
		request.Header.Del("Origin")
	}
	if referer != "" {
		request.Header.Set("Referer", referer)
	}
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func TestSessionCookieOriginGuard(t *testing.T) {
	previousSecure := common.SessionCookieSecure
	previousTrustedURLs := common.SessionCookieTrustedURLs
	common.SessionCookieSecure = true
	common.SessionCookieTrustedURLs = []string{"https://trusted.example.com"}
	t.Cleanup(func() {
		common.SessionCookieSecure = previousSecure
		common.SessionCookieTrustedURLs = previousTrustedURLs
	})

	tests := []struct {
		name     string
		origin   string
		referer  string
		expected int
	}{
		{name: "same origin", origin: "https://panel.example.com", expected: http.StatusNoContent},
		{name: "trusted exact origin", origin: "https://trusted.example.com", expected: http.StatusNoContent},
		{name: "referer fallback", referer: "https://panel.example.com/profile", expected: http.StatusNoContent},
		{name: "missing both", expected: http.StatusForbidden},
		{name: "null origin", origin: "null", expected: http.StatusForbidden},
		{name: "suffix attack", origin: "https://trusted.example.com.evil.test", expected: http.StatusForbidden},
		{name: "scheme mismatch", origin: "http://panel.example.com", expected: http.StatusForbidden},
		{name: "path in origin", origin: "https://panel.example.com/profile", expected: http.StatusForbidden},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			response := runOriginGuardRequest(t, test.origin, test.referer)
			assert.Equal(t, test.expected, response.Code)
			assert.Empty(t, response.Header().Get("Access-Control-Allow-Origin"))
		})
	}
}

func TestSessionCookieOriginGuardDevelopmentCompatibility(t *testing.T) {
	previousSecure := common.SessionCookieSecure
	previousTrustedURLs := common.SessionCookieTrustedURLs
	t.Cleanup(func() {
		common.SessionCookieSecure = previousSecure
		common.SessionCookieTrustedURLs = previousTrustedURLs
	})
	common.SessionCookieTrustedURLs = nil

	tests := []struct {
		name     string
		secure   bool
		origin   string
		expected int
	}{
		{name: "insecure mode allows mismatched development origins", origin: "http://localhost:3001", expected: http.StatusNoContent},
		{name: "insecure mode allows missing origin", expected: http.StatusNoContent},
		{name: "secure mode rejects mismatched development origins", secure: true, origin: "http://localhost:3001", expected: http.StatusForbidden},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			common.SessionCookieSecure = test.secure

			gin.SetMode(gin.TestMode)
			router := gin.New()
			router.POST("/api/user/auth/refresh", SessionCookieOriginGuard(), func(c *gin.Context) {
				c.Status(http.StatusNoContent)
			})
			request := httptest.NewRequest(http.MethodPost, "http://localhost:3000/api/user/auth/refresh", nil)
			request.Host = "localhost:3000"
			if test.origin != "" {
				request.Header.Set("Origin", test.origin)
			}
			response := httptest.NewRecorder()
			router.ServeHTTP(response, request)

			assert.Equal(t, test.expected, response.Code)
			assert.Empty(t, response.Header().Get("Access-Control-Allow-Origin"))
		})
	}
}

func TestSessionCookieOriginGuardBehindTLSProxy(t *testing.T) {
	previousSecure := common.SessionCookieSecure
	previousTrustedURLs := common.SessionCookieTrustedURLs
	common.SessionCookieSecure = true
	common.SessionCookieTrustedURLs = []string{"https://trusted.example.com"}
	t.Cleanup(func() {
		common.SessionCookieSecure = previousSecure
		common.SessionCookieTrustedURLs = previousTrustedURLs
	})

	gin.SetMode(gin.TestMode)
	router := gin.New()
	require.NoError(t, router.SetTrustedProxies(nil))
	paths := []string{"/api/user/auth/refresh", "/api/user/auth/logout"}
	for _, path := range paths {
		router.POST(path, SessionCookieOriginGuard(), func(c *gin.Context) {
			c.Status(http.StatusNoContent)
		})
	}

	tests := []struct {
		name           string
		host           string
		origin         string
		referer        string
		forwardedProto string
		forwardedHost  string
		expected       int
	}{
		{name: "same host without forwarding headers", origin: "https://panel.example.com", expected: http.StatusNoContent},
		{name: "same host with https forwarding", origin: "https://panel.example.com", forwardedProto: "https", expected: http.StatusNoContent},
		{name: "another public domain", host: "other.example.com", origin: "https://other.example.com", expected: http.StatusNoContent},
		{name: "referer fallback", referer: "https://panel.example.com/dashboard/overview", expected: http.StatusNoContent},
		{name: "explicit trusted origin", host: "internal:3000", origin: "https://trusted.example.com", expected: http.StatusNoContent},
		{name: "default https port", host: "panel.example.com:443", origin: "https://panel.example.com", expected: http.StatusNoContent},
		{name: "custom https port", host: "panel.example.com:8443", origin: "https://panel.example.com:8443", expected: http.StatusNoContent},
		{name: "ipv6 host", host: "[2001:db8::1]:8443", origin: "https://[2001:db8::1]:8443", expected: http.StatusNoContent},
		{name: "http origin", origin: "http://panel.example.com", expected: http.StatusForbidden},
		{name: "forwarded scheme cannot allow http", origin: "http://panel.example.com", forwardedProto: "http", expected: http.StatusForbidden},
		{name: "cross origin with forged forwarding", origin: "https://evil.example.com", forwardedProto: "https", forwardedHost: "evil.example.com", expected: http.StatusForbidden},
		{name: "host suffix attack", origin: "https://panel.example.com.evil.test", expected: http.StatusForbidden},
		{name: "different https port", origin: "https://panel.example.com:8443", expected: http.StatusForbidden},
		{name: "missing source origin", expected: http.StatusForbidden},
		{name: "null origin does not fall back to referer", origin: "null", referer: "https://panel.example.com/dashboard", expected: http.StatusForbidden},
		{name: "multiple origins", origin: "https://panel.example.com, https://evil.example.com", expected: http.StatusForbidden},
	}
	for _, test := range tests {
		for _, path := range paths {
			t.Run(test.name+path, func(t *testing.T) {
				host := test.host
				if host == "" {
					host = "panel.example.com"
				}
				request := httptest.NewRequest(http.MethodPost, "http://"+host+path, nil)
				request.RemoteAddr = "198.51.100.10:12345"
				if test.origin != "" {
					request.Header.Set("Origin", test.origin)
				}
				if test.referer != "" {
					request.Header.Set("Referer", test.referer)
				}
				request.Header.Set("X-Forwarded-Proto", test.forwardedProto)
				request.Header.Set("X-Forwarded-Host", test.forwardedHost)
				response := httptest.NewRecorder()
				router.ServeHTTP(response, request)

				assert.Equal(t, test.expected, response.Code)
				assert.Empty(t, response.Header().Get("Access-Control-Allow-Origin"))
			})
		}
	}
}
