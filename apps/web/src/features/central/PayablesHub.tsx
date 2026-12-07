import { NavLink } from 'react-router-dom';
import type { AccountSnapshot } from '../../auth/contracts';
import type { Rpc } from '../ledger/contracts';
import { useRecurrenceOperations } from '../recurrences/OperationHost';
import { SeriesForm } from '../recurrences/forms';
import { useCentralOperations } from './operations';
import { PayableForm } from './forms';

/** One entry point for bills: asks "every month or once?" and links to both lists. */
export function PayablesHub({ rpc, snapshot }: { rpc: Rpc; snapshot: AccountSnapshot }) {
  const operations = useRecurrenceOperations(), central = useCentralOperations(rpc, snapshot.space_id);
  const back = () => document.getElementById('payables-hub-title') ?? undefined;
  return <section className="panel personal-panel payables-hub" aria-labelledby="payables-hub-title">
    <h2 id="payables-hub-title" tabIndex={-1}>Nova conta a pagar</h2>
    <p>Ela se repete todo mês ou é uma vez só?</p>
    <div className="ledger-actions">
      <button className="button primary" onClick={() => operations.open({ returnFocus: back(), title: 'Nova conta de todo mês', form: submit => <SeriesForm command="C01" rpc={rpc} snapshot={snapshot} submit={submit} /> })}>Todo mês</button>
      <button className="button secondary" onClick={() => central.open({ returnFocus: back(), title: 'Nova conta de uma vez', form: submit => <PayableForm action="create" rpc={rpc} snapshot={snapshot} submit={submit} /> })}>Uma vez só</button>
    </div>
  </section>;
}

/** Tabs shared by every bills screen. */
export function PayablesTabs() {
  return <nav className="rec-tabs" aria-label="Contas a pagar"><NavLink end to="/app/vencimentos">Próximas</NavLink><NavLink end to="/app/recorrencias">Todo mês</NavLink><NavLink end to="/app/avulsas">Uma vez</NavLink><NavLink end to="/app/recorrencias/calendario">Calendário</NavLink></nav>;
}
