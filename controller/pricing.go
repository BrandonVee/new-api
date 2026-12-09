package controller

import (
	"maps"
	"slices"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/model"
	"github.com/BrandonVee/ai-gateway/service"
	"github.com/BrandonVee/ai-gateway/setting"
	"github.com/BrandonVee/ai-gateway/setting/ratio_setting"

	"github.com/gin-gonic/gin"
)

func filterPricingByUsableGroups(pricing []model.Pricing, usableGroup map[string]string) []model.Pricing {
	if len(pricing) == 0 {
		return pricing
	}
	if len(usableGroup) == 0 {
		return []model.Pricing{}
	}

	filtered := make([]model.Pricing, 0, len(pricing))
	for _, item := range pricing {
		if common.StringsContains(item.EnableGroup, "all") {
			filtered = append(filtered, item)
			continue
		}
		for _, group := range item.EnableGroup {
			if _, ok := usableGroup[group]; ok {
				filtered = append(filtered, item)
				break
			}
		}
	}
	return filtered
}

func GetPricing(c *gin.Context) {
	pricing := model.GetPricing()
	userId, exists := c.Get("id")
	membershipEnabled := ratio_setting.MembershipLevelsEnabled()
	usableGroup := map[string]string{}
	groupRatio := map[string]float64{}
	maps.Copy(groupRatio, ratio_setting.GetGroupRatioCopy())
	var group string
	if exists {
		user, err := model.GetUserCache(userId.(int))
		if err != nil && membershipEnabled {
			common.ApiError(c, err)
			return
		}
		if err == nil {
			group = user.Group
			if !membershipEnabled {
				for g := range groupRatio {
					ratio, ok := ratio_setting.GetGroupGroupRatio(group, g)
					if ok {
						groupRatio[g] = ratio
					}
				}
			}
		}
	}

	var membership gin.H
	autoGroups := []string{}
	if membershipEnabled {
		level, ratio, configured, err := model.GetEffectiveMembershipLevel(c.GetInt("id"), group)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		clear(groupRatio)
		if configured {
			name := setting.GetMembershipLevelName(level)
			membership = gin.H{"id": level, "name": name, "ratio": ratio}
			groupRatio[level] = ratio
			usableGroup[level] = name
		}
		pricing = slices.DeleteFunc(slices.Clone(pricing), func(item model.Pricing) bool {
			return !configured || !slices.Contains(item.EnableGroup, level)
		})
	} else {
		usableGroup = service.GetUserUsableGroups(group)
		pricing = filterPricingByUsableGroups(pricing, usableGroup)
		autoGroups = service.GetUserAutoGroup(group)
		for group := range groupRatio {
			if _, ok := usableGroup[group]; !ok {
				delete(groupRatio, group)
			}
		}
	}

	response := gin.H{
		"success":            true,
		"data":               pricing,
		"vendors":            model.GetVendors(),
		"group_ratio":        groupRatio,
		"usable_group":       usableGroup,
		"supported_endpoint": model.GetSupportedEndpointMap(),
		"auto_groups":        autoGroups,
		"pricing_version":    "a42d372ccf0b5dd13ecf71203521f9d2",
	}
	if membershipEnabled {
		response["membership_level"] = membership
	}
	c.JSON(200, response)
}

func ResetModelRatio(c *gin.Context) {
	defaultStr := ratio_setting.DefaultModelRatio2JSONString()
	err := model.UpdateOption("ModelRatio", defaultStr)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	err = ratio_setting.UpdateModelRatioByJSONString(defaultStr)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Model ratios reset", nil)
}
