package ratio_setting

import (
	"errors"
	"math"
	"regexp"
	"sync/atomic"

	"github.com/BrandonVee/ai-gateway/common"
	"github.com/shopspring/decimal"
)

const MembershipSpendThresholdsOption = "MembershipSpendThresholds"

var membershipSpendThresholds atomic.Pointer[map[string]decimal.Decimal]
var membershipSpendAmountPattern = regexp.MustCompile(`^[0-9]{1,10}(\.[0-9]{1,2})?$`)

func parseMembershipSpendThresholds(value string) (map[string]decimal.Decimal, error) {
	var thresholds map[string]string
	if err := common.UnmarshalJsonStr(value, &thresholds); err != nil || thresholds == nil {
		return nil, errors.New("Enter valid membership spend thresholds")
	}
	parsed := make(map[string]decimal.Decimal, len(thresholds))
	seen := make(map[string]struct{}, len(thresholds))
	for level, amount := range thresholds {
		if !membershipSpendAmountPattern.MatchString(amount) || level == "" ||
			level == DefaultMembershipLevel || level == "auto" || level == "all" {
			return nil, errors.New("Enter valid membership spend thresholds")
		}
		price, err := decimal.NewFromString(amount)
		if err != nil || !price.IsPositive() || price.GreaterThan(decimal.NewFromInt(1_000_000_000)) {
			return nil, errors.New("Enter valid membership spend thresholds")
		}
		if _, duplicate := seen[price.String()]; duplicate {
			return nil, errors.New("Membership spend thresholds must be different")
		}
		seen[price.String()] = struct{}{}
		parsed[level] = price
	}
	return parsed, nil
}

func ValidateMembershipSpendThresholds(value string) error {
	thresholds, err := parseMembershipSpendThresholds(value)
	if err != nil {
		return err
	}
	for level := range thresholds {
		if _, _, ok := ResolveMembershipLevel(level); !ok {
			return errors.New("Enter valid membership spend thresholds")
		}
	}
	return nil
}

func SetMembershipSpendThresholds(value string) error {
	thresholds, err := parseMembershipSpendThresholds(value)
	if err == nil {
		membershipSpendThresholds.Store(&thresholds)
	}
	return err
}

func HasMembershipSpendThresholds() bool {
	thresholds := membershipSpendThresholds.Load()
	return thresholds != nil && len(*thresholds) > 0
}

// EarnedMembershipLevel starts at the account's assigned level and promotes
// through levels ordered by their cumulative spend threshold.
func EarnedMembershipLevel(assigned string, settledQuota int64) string {
	if assigned == "" {
		assigned = DefaultMembershipLevel
	}
	thresholds := membershipSpendThresholds.Load()
	if !MembershipLevelsEnabled() || thresholds == nil || settledQuota <= 0 {
		return assigned
	}
	best, ranked := (*thresholds)[assigned]
	if !ranked && assigned != DefaultMembershipLevel {
		return assigned
	}
	quota := decimal.NewFromInt(settledQuota)
	quotaPerUnit := common.QuotaPerUnit
	if quotaPerUnit <= 0 || math.IsNaN(quotaPerUnit) || math.IsInf(quotaPerUnit, 0) {
		return assigned
	}
	unitsPerDollar := decimal.NewFromFloat(quotaPerUnit)
	for level, amount := range *thresholds {
		if !amount.GreaterThan(best) || amount.Mul(unitsPerDollar).GreaterThan(quota) {
			continue
		}
		if _, _, configured := ResolveMembershipLevel(level); configured {
			assigned, best = level, amount
		}
	}
	return assigned
}
