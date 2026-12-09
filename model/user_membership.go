package model

import (
	"context"
	"math"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/BrandonVee/ai-gateway/setting/ratio_setting"
	"gorm.io/gorm"
)

func RecordSettledMembershipSpend(ctx context.Context, userID, quota int) {
	if !ratio_setting.MembershipLevelsEnabled() || quota <= 0 || userID <= 0 {
		return
	}
	room := int64(math.MaxInt64) - int64(quota)
	err := DB.WithContext(context.WithoutCancel(ctx)).Model(&User{}).Where("id = ?", userID).
		UpdateColumn("membership_spend_quota", gorm.Expr(
			"CASE WHEN membership_spend_quota > ? THEN ? ELSE membership_spend_quota + ? END",
			room, int64(math.MaxInt64), quota,
		)).Error
	if err != nil {
		common.SysError(common.LogText("failed to record settled membership spend for user %d: %v", userID, err))
	}
}

// GetEffectiveMembershipLevel reads the assigned level and settled spend
// together so a concurrent upgrade or subscription change uses a consistent row.
func GetEffectiveMembershipLevel(userID int, assigned string) (string, float64, bool, error) {
	if userID > 0 && ratio_setting.HasMembershipSpendThresholds() {
		var user User
		if err := DB.Select(commonGroupCol, "membership_spend_quota").First(&user, userID).Error; err != nil {
			return "", 0, false, err
		}
		assigned = ratio_setting.EarnedMembershipLevel(user.Group, user.MembershipSpendQuota)
	}
	level, ratio, ok := ratio_setting.ResolveMembershipLevel(assigned)
	return level, ratio, ok, nil
}
