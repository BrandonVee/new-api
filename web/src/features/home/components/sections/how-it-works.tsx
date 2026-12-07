import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { CodeBlockFrame } from '@/components/ai-elements/code-block-frame'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

interface HowItWorksProps {
  baseUrl: string
  isAuthenticated?: boolean
}

export function HowItWorks(props: HowItWorksProps) {
  const { t } = useTranslation()
  const baseUrl = props.baseUrl.replace(/\/+$/, '')
  const endpoint = `${baseUrl}/v1`
  const code = [
    'from openai import OpenAI',
    '',
    'client = OpenAI(',
    `    base_url=${JSON.stringify(endpoint)},`,
    '    api_key="YOUR_API_KEY",',
    ')',
    '',
    'response = client.chat.completions.create(',
    '    model="YOUR_MODEL_NAME",',
    '    messages=[{"role": "user", "content": "Hello!"}],',
    ')',
    '',
    'print(response.choices[0].message.content)',
  ].join('\n')
  const steps = [
    {
      title: t('Select model'),
      description: t(
        'Find the right model for your next idea, from text and code to multimodal experiences.'
      ),
      action: (
        <Button variant='link' render={<a href='#models' />}>
          {t('Explore models')}
        </Button>
      ),
    },
    {
      title: t('Get your API key'),
      description: t(
        'Create a key in the console and choose your access settings.'
      ),
      action: (
        <Button
          variant='link'
          render={<Link to={props.isAuthenticated ? '/keys' : '/sign-in'} />}
        >
          {t('Get your API key')}
        </Button>
      ),
    },
    {
      title: t('Make your first request'),
      description: t(
        'Set your base URL, choose an available model, and keep the SDK you already use.'
      ),
      action: (
        <Button variant='link' render={<a href='#gateway-example' />}>
          {t('Python integration example')}
        </Button>
      ),
    },
  ]

  return (
    <section
      id='guide'
      className='gateway-section service-guide'
      aria-labelledby='gateway-start-title'
    >
      <div id='get-started' className='gateway-container'>
        <header className='service-heading'>
          <p>{t('Integration guide')}</p>
          <h2 id='gateway-start-title'>
            {t('Make your first model call in three steps')}
          </h2>
        </header>
        <ol className='service-feature-grid'>
          {steps.map((step, index) => (
            <li key={step.title}>
              <Card className='service-guide-card'>
                <span aria-hidden='true' className='service-step-number'>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
                {step.action}
              </Card>
            </li>
          ))}
        </ol>
        <div id='gateway-example' className='service-sdk'>
          <div className='gateway-endpoint flex min-w-0 items-center gap-3 rounded-xl px-4 py-2'>
            <span className='shrink-0 text-xs font-medium'>
              {t('Base URL')}
            </span>
            <code
              className='min-w-0 flex-1 overflow-x-auto text-xs'
              tabIndex={0}
            >
              {endpoint}
            </code>
            <CopyButton value={endpoint} aria-label={t('Copy base URL')} />
          </div>
          <CodeBlockFrame
            className='gateway-code-demo'
            showToolbar
            title='quickstart.py'
            endActions={<CopyButton value={code} aria-label={t('Copy code')} />}
          >
            <pre
              className='p-4 text-xs leading-6 sm:p-6 sm:text-sm'
              tabIndex={0}
              aria-label={t('Python integration example')}
            >
              <code>{code}</code>
            </pre>
          </CodeBlockFrame>
        </div>
      </div>
    </section>
  )
}
