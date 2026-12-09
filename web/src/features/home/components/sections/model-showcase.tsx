import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { EmptyState as NoMatchingModels } from '@/features/pricing/components/empty-state'
import { ModelCardGrid } from '@/features/pricing/components/model-card-grid'
import { PricingSidebar } from '@/features/pricing/components/pricing-sidebar'
import { PricingTable } from '@/features/pricing/components/pricing-table'
import { PricingToolbar } from '@/features/pricing/components/pricing-toolbar'
import { SearchBar } from '@/features/pricing/components/search-bar'
import { EXCLUDED_GROUPS } from '@/features/pricing/constants'
import { useCatalogFilters } from '@/features/pricing/hooks/use-filters'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { getModuleAccessFromStatus } from '@/lib/nav-modules'
import { statusQueryOptions } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/home-model-market.css'

export function ModelShowcase() {
  const { t } = useTranslation()
  const status = useQuery(statusQueryOptions)
  const loggedIn = useAuthStore((state) => Boolean(state.auth.user))
  const access = getModuleAccessFromStatus(status.data ?? null, 'pricing')

  let content = <LoadingState />
  if (
    status.isError ||
    (status.isSuccess && (!status.data || !access.enabled))
  ) {
    content = <EmptyState bordered title={t('Unavailable')} />
  } else if (status.isSuccess && access.requireAuth && !loggedIn) {
    content = (
      <div className='flex justify-center'>
        <Button
          render={<Link to='/sign-in' search={{ redirect: '/pricing' }} />}
        >
          {t('Please sign in to view {{module}}.', {
            module: t('Model Square'),
          })}
        </Button>
      </div>
    )
  } else if (status.isSuccess) {
    content = <ModelCatalog />
  }

  return (
    <section
      id='models'
      className='gateway-market'
      aria-labelledby='gateway-models-title'
    >
      <div className='gateway-container'>
        <header className='gateway-section-heading gateway-market-heading'>
          <span>{t('Model square · API catalog')}</span>
          <h2 id='gateway-models-title'>{t('Find the right AI model')}</h2>
          <p>
            {t(
              'Filter by provider, endpoint, and tags, then compare prices and explore model details.'
            )}
          </p>
        </header>
        {content}
      </div>
    </section>
  )
}

function ModelCatalog() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const catalog = usePricingData()
  const filters = useCatalogFilters(
    catalog.models,
    undefined,
    catalog.membershipEnabled
  )
  const clearAll = () => {
    filters.clearFilters()
    filters.clearSearch()
  }

  if (catalog.isLoading) return <LoadingState />
  if (catalog.error) {
    return (
      <ErrorState
        title={t('Failed to load models')}
        onRetry={() => void catalog.refetch()}
      />
    )
  }

  const sidebar = {
    quotaTypeFilter: filters.quotaTypeFilter,
    endpointTypeFilter: filters.endpointTypeFilter,
    vendorFilter: filters.vendorFilter,
    groupFilter: filters.groupFilter,
    tagFilter: filters.tagFilter,
    onQuotaTypeChange: filters.setQuotaTypeFilter,
    onEndpointTypeChange: filters.setEndpointTypeFilter,
    onVendorChange: filters.setVendorFilter,
    onGroupChange: filters.setGroupFilter,
    onTagChange: filters.setTagFilter,
    vendors: catalog.vendors,
    groups: catalog.membershipEnabled
      ? []
      : Object.keys(catalog.usableGroup).filter(
          (group) => !EXCLUDED_GROUPS.includes(group)
        ),
    groupRatios: catalog.groupRatio,
    tags: filters.availableTags,
    models: catalog.models,
    hasActiveFilters: filters.hasActiveFilters || Boolean(filters.searchInput),
    onClearFilters: clearAll,
  }
  const results = {
    models: filters.filteredModels,
    priceRate: catalog.priceRate,
    usdExchangeRate: catalog.usdExchangeRate,
    tokenUnit: filters.tokenUnit,
    showRechargePrice: filters.showRechargePrice,
    selectedGroup: filters.groupFilter,
    onModelClick: (modelName: string) => {
      void navigate({ to: '/pricing/$modelId', params: { modelId: modelName } })
    },
  }

  let content = <EmptyState bordered title={t('No models available')} />
  if (catalog.models.length && !filters.filteredModels.length) {
    content = (
      <NoMatchingModels
        searchQuery={filters.searchInput}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={clearAll}
      />
    )
  } else if (filters.filteredModels.length) {
    content =
      filters.viewMode === 'card' ? (
        <ModelCardGrid {...results} />
      ) : (
        <PricingTable {...results} />
      )
  }

  return (
    <div className='gateway-market-layout'>
      <PricingSidebar
        {...sidebar}
        className='gateway-market-sidebar hidden lg:block'
      />
      <div className='gateway-market-main min-w-0'>
        <PricingToolbar
          showPriceControls={false}
          searchControl={
            <SearchBar
              value={filters.searchInput}
              onChange={filters.setSearchInput}
              onClear={filters.clearSearch}
              placeholder={t(
                'Search model name, provider, endpoint, or tag...'
              )}
            />
          }
          {...sidebar}
          filteredCount={filters.filteredModels.length}
          totalCount={catalog.models.length}
          sortBy={filters.sortBy}
          onSortChange={filters.setSortBy}
          tokenUnit={filters.tokenUnit}
          onTokenUnitChange={filters.setTokenUnit}
          showRechargePrice={filters.showRechargePrice}
          onRechargePriceChange={filters.setShowRechargePrice}
          viewMode={filters.viewMode}
          onViewModeChange={filters.setViewMode}
          activeFilterCount={filters.activeFilterCount}
        />
        {content}
      </div>
    </div>
  )
}
