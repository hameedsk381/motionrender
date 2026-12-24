import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Field, Notice, useUi } from '../ui';

type Provider = { id: string; label: string; model: string; /** Models that write a whole film well. */ films?: string[]; keyUrl?: string; note?: string };
type Tested = { ok: boolean; error?: string; sees?: boolean; /** The plan's tokens a minute, when that is less than a film needs. */ limit?: number };
type Saved = { provider: string; model: string; baseUrl?: string; keyHint: string };
type State = { settings: Saved | null; providers: Provider[] };

/** The person's saved AI connection on the hosted service: null while loading, `settings: null` when none is saved yet. */
export function useAiConnection(enabled: boolean) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => api<State>('/api/ai-settings').then(setState, cause => setError((cause as Error).message)), []);
  useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
  return { state, error, reload };
}

/** Settings for the hosted service: the person connects their own AI provider, model and key. The service has none of its own. */
export function AiConnectionCard() {
  const { toast } = useUi();
  const { state, error, reload } = useAiConnection(true);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | ''>('');
  const [result, setResult] = useState<{ tone: 'success' | 'warn' | 'error'; title: string; text: string } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [listing, setListing] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' });

  useEffect(() => {
    if (!state) return;
    const saved = state.settings;
    setProvider(saved?.provider ?? state.providers[0]?.id ?? '');
    setModel(saved?.model ?? state.providers[0]?.model ?? '');
    setBaseUrl(saved?.baseUrl ?? '');
    setApiKey('');
  }, [state]);

  if (error) return <Notice tone="error" title="Could not load your AI connection">{error}</Notice>;
  if (!state) return null;

  const saved = state.settings;
  const chosen = state.providers.find(item => item.id === provider);
  const films = chosen?.films ?? [];
  const keptKey = saved?.provider === provider;
  // A model name belongs to one provider, so changing provider starts from the one suggested for it (or the one already saved).
  const choose = (id: string) => {
    setProvider(id); setResult(null); setModels([]); setListing({ busy: false, error: '' }); setApiKey('');
    setModel(saved?.provider === id ? saved.model : state.providers.find(item => item.id === id)?.model ?? '');
    setBaseUrl(saved?.provider === id ? saved.baseUrl ?? '' : '');
  };
  const loadModels = async () => {
    setListing({ busy: true, error: '' });
    try {
      const found = await api<{ models: string[]; error?: string }>('/api/ai-settings/models', body());
      setModels(found.models); setListing({ busy: false, error: found.error ?? '' });
    } catch (cause) { setListing({ busy: false, error: (cause as Error).message }); }
  };
  const body = () => ({ provider, model: model.trim(), baseUrl: baseUrl.trim() || undefined, apiKey: apiKey.trim() || undefined });
  const run = async (kind: 'save' | 'test' | 'remove') => {
    setBusy(kind); setResult(null);
    try {
      if (kind === 'test') {
        const outcome = await api<Tested>('/api/ai-settings/test', body());
        const gaps = [
          outcome.limit ? `Your plan allows ${outcome.limit.toLocaleString('en')} tokens a minute, which is less than one film needs, so films may fail or come out simpler. A higher plan or another provider fixes this.` : '',
          outcome.ok && !outcome.sees ? 'This model cannot look at pictures, so it cannot check and improve its own films.' : '',
        ].filter(Boolean);
        setResult(!outcome.ok ? { tone: 'error', title: 'Could not connect', text: outcome.error ?? 'The model did not answer.' }
          : gaps.length ? { tone: 'warn', title: 'Connected, but not ideal for films', text: gaps.join(' ') }
          : { tone: 'success', title: 'Ready to make films', text: 'The model answered, can look at pictures, and your plan has room for a whole film.' });
      } else if (kind === 'save') {
        await api('/api/ai-settings', body());
        toast('AI connection saved', 'success');
        await reload();
      } else {
        await api('/api/ai-settings/clear', {});
        toast('AI connection removed', 'success');
        await reload();
      }
    } catch (cause) {
      setResult({ tone: 'error', title: 'Could not do that', text: (cause as Error).message });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="card" style={{ padding: 20, marginBottom: 20 }}>
      <div className="brand-kit-head">
        <div>
          <b>Your AI model</b>
          <p>The studio has no AI of its own. Connect yours: pick a provider, a model and your API key, and your videos are made with it. The key is stored encrypted and never shown again.</p>
        </div>
        {saved ? <Badge tone="green">Connected</Badge> : <Badge tone="amber">Not connected</Badge>}
      </div>

      <div className="brand-kit">
        <div className="brand-kit-grid">
          <Field label="Provider">
            <select className="input" value={provider} onChange={event => choose(event.target.value)} aria-label="AI provider">
              {state.providers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </Field>
          <Field label="Model" hint={films.includes(model) ? 'Good for films' : films.length ? `Good for films: ${films.join(', ')}` : 'The exact model name your provider uses'}>
            <input className="input" value={model} list="ai-models" onChange={event => { setModel(event.target.value); setResult(null); }} placeholder="Model name" />
            <datalist id="ai-models">{[...new Set([...films, ...models])].map(name => <option key={name} value={name}>{films.includes(name) ? 'Good for films' : undefined}</option>)}</datalist>
          </Field>
        </div>
        {chosen?.note ? <Notice tone="warn">{chosen.note}</Notice> : null}

        {provider === 'custom' || baseUrl ? (
          <Field label="Service address" hint={provider === 'custom' ? 'The OpenAI-compatible address, for example https://api.example.com/v1' : 'Leave blank to use the provider’s own address'}>
            <input className="input" value={baseUrl} onChange={event => { setBaseUrl(event.target.value); setResult(null); }} placeholder="https://…" />
          </Field>
        ) : null}

        <Field label="API key" hint={saved && keptKey ? `Saved (${saved.keyHint}). Leave blank to keep it.` : 'You pay your provider directly for what your films use'}>
          <input className="input" type="password" autoComplete="off" value={apiKey} onChange={event => { setApiKey(event.target.value); setResult(null); }} placeholder={saved && keptKey ? saved.keyHint : 'Paste your key'} />
        </Field>
        {chosen?.keyUrl ? <p className="sub" style={{ margin: '-6px 0 0' }}><a href={chosen.keyUrl} target="_blank" rel="noreferrer noopener" style={{ textDecoration: 'underline' }}>Get a key from {chosen.label}</a></p> : null}
        {listing.error ? <Notice tone="error" title="Could not list the models">{listing.error}</Notice> : models.length ? <p className="sub" role="status" style={{ margin: 0 }}>{models.length} models found. Pick one in the Model box.</p> : null}

        {result ? <Notice tone={result.tone} title={result.title}>{result.text}</Notice> : null}

        <div className="brand-kit-foot">
          <Button variant="primary" loading={busy === 'save'} onClick={() => void run('save')}>Save</Button>
          <Button variant="secondary" loading={busy === 'test'} onClick={() => void run('test')}>Test connection</Button>
          <Button variant="ghost" loading={listing.busy} disabled={!apiKey.trim() && !keptKey} onClick={() => void loadModels()}>Show my models</Button>
          {saved ? <Button variant="ghost" loading={busy === 'remove'} onClick={() => void run('remove')}>Remove</Button> : null}
        </div>
      </div>
    </div>
  );
}
