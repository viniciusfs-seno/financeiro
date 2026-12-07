import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../components/preferences';
import { civilLabel, formatMinor } from '../../lib/money';
import type { Rpc } from '../ledger/contracts';

interface HabitsData {
  today: string; streak_days: number; registered_today: boolean;
  last_month: { from: string; to: string; movements: number; income_minor: string; expense_minor: string; top_expenses: { category: string; amount_minor: string }[] };
  first_steps: { custom_category: boolean; movement: boolean; payable: boolean; muse: boolean };
}
const steps: [keyof HabitsData['first_steps'], string, string][] = [
  ['movement', 'Fazer o primeiro lançamento', '/app/novo-lancamento'],
  ['custom_category', 'Criar uma categoria do seu jeito', '/app/ajustes/categorias'],
  ['payable', 'Cadastrar uma conta a pagar', '/app/vencimentos'],
  ['muse', 'Conectar o Muse no WhatsApp', '/app/ajustes'],
];

/** Optional visual support: rewards the habit of registering, never the amounts. */
export function Habits({ rpc, space }: { rpc: Rpc; space: string }) {
  const { experience, hidden } = usePreferences();
  const [data, setData] = useState<HabitsData | null>(null);
  const show = experience.motivation && !hidden;
  useEffect(() => {
    if (!show) return;
    const abort = new AbortController();
    rpc('get_personal_habits', {}, abort.signal).then(value => { if (!abort.signal.aborted) setData(value as HabitsData); }).catch(() => undefined);
    return () => abort.abort();
  }, [rpc, space, show]);
  if (!show || !data || typeof data.streak_days !== 'number' || !data.last_month || !data.first_steps) return null;
  const done = steps.filter(([key]) => data.first_steps[key]).length;
  const month = data.last_month, closing = Number(data.today.slice(8, 10)) <= 7 && month.movements > 0;
  return <section className="panel personal-panel habits" aria-labelledby="habits-title">
    <h2 id="habits-title">Seu ritmo</h2>
    <p className="habits-streak">{data.streak_days > 0
      ? <><strong>{data.streak_days === 1 ? '1 dia seguido' : `${data.streak_days} dias seguidos`}</strong> registrando.{!data.registered_today && ' Registre algo hoje para continuar.'}</>
      : 'Registre um gasto hoje para começar uma sequência.'}</p>
    {closing && <div className="habits-month"><h3>Mês passado registrado ✓</h3>
      <p>De {civilLabel(month.from)} a {civilLabel(month.to)}: entrou {formatMinor(month.income_minor)} e saiu {formatMinor(month.expense_minor)}, em {month.movements} lançamentos.</p>
      {month.top_expenses.length > 0 && <p>Maiores gastos: {month.top_expenses.map(t => `${t.category} (${formatMinor(t.amount_minor)})`).join(', ')}.</p>}</div>}
    {done < steps.length && <div className="habits-steps"><h3>Primeiros passos · {done + 1} de {steps.length + 1}</h3>
      <progress max={steps.length + 1} value={done + 1} aria-label="Primeiros passos concluídos" />
      <ul><li className="done">✓ Criar sua conta</li>{steps.map(([key, label, to]) => <li key={key} className={data.first_steps[key] ? 'done' : undefined}>{data.first_steps[key] ? `✓ ${label}` : <Link to={to}>{label}</Link>}</li>)}</ul></div>}
  </section>;
}
