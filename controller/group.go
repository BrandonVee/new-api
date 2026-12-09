package controller

import (
	"net/http"
	"slices"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/model"
	"github.com/BrandonVee/ai-gateway/service"
	"github.com/BrandonVee/ai-gateway/setting"
	"github.com/BrandonVee/ai-gateway/setting/ratio_setting"

	"github.com/gin-gonic/gin"
)

func GetGroups(c *gin.Context) {
	groupNames := make([]string, 0)
	membershipEnabled := ratio_setting.MembershipLevelsEnabled()
	levelNames := make(map[string]string)
	for groupName := range ratio_setting.GetGroupRatioCopy() {
		if membershipEnabled {
			if _, _, ok := ratio_setting.ResolveMembershipLevel(groupName); !ok {
				continue
			}
			levelNames[groupName] = setting.GetMembershipLevelName(groupName)
		}
		groupNames = append(groupNames, groupName)
	}
	slices.Sort(groupNames)
	response := gin.H{
		"success": true,
		"message": "",
		"data":    groupNames,
	}
	if membershipEnabled {
		response["membership_level_names"] = levelNames
	}
	c.JSON(http.StatusOK, response)
}

func GetUserGroups(c *gin.Context) {
	usableGroups := make(map[string]map[string]any)
	userGroup := ""
	userId := c.GetInt("id")
	userGroup, _ = model.GetUserGroup(userId, false)
	if ratio_setting.MembershipLevelsEnabled() {
		level, ratio, configured, err := model.GetEffectiveMembershipLevel(userId, userGroup)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		if configured {
			name := setting.GetMembershipLevelName(level)
			usableGroups[level] = map[string]any{
				"ratio": ratio,
				"desc":  name,
			}
			c.JSON(http.StatusOK, gin.H{
				"success":          true,
				"message":          "",
				"data":             usableGroups,
				"membership_level": gin.H{"id": level, "name": name},
			})
			return
		}
		common.ApiSuccess(c, usableGroups)
		return
	}
	userUsableGroups := service.GetUserUsableGroups(userGroup)
	for groupName, _ := range ratio_setting.GetGroupRatioCopy() {
		// UserUsableGroups contains the groups that the user can use
		if desc, ok := userUsableGroups[groupName]; ok {
			usableGroups[groupName] = map[string]any{
				"ratio": service.GetUserGroupRatio(userGroup, groupName),
				"desc":  desc,
			}
		}
	}
	if _, ok := userUsableGroups["auto"]; ok {
		usableGroups["auto"] = map[string]any{
			"ratio": "auto",
			"desc":  setting.GetUsableGroupDescription("auto"),
		}
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    usableGroups,
	})
}
