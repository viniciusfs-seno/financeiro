import { Landmark, Sprout, ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Snapshot } from '../data/demo';
import { Money, PageHeader } from '../components/ui';

export function Accounts({ snapshot }: { snapshot: Snapshot }) {
  return <><PageHeader title="Contas" subtitle="Lugares diferentes. Uma visão do seu dinheiro." />
    <div className="accounts-total"><span>Saldo das contas da amostra</span><Money minor={snapshot.balanceMinor} /><span>Referência: 14/10/2026</span></div>
    <div className="account-grid">{snapshot.accounts.map((account, i) => { const Icon = i === 0 ? Landmark : Sprout; return <section className="panel account-card" key={account.id}>
      <div className="account-card-top"><span className={`account-emblem ${i ? 'reserve' : ''}`}><Icon size={25} aria-hidden="true" /></span><span className="quiet-tag">CONTA FICTÍCIA</span></div>
      <h2>{account.name}</h2><p className="small-muted">{account.detail}</p><div className="account-card-balance"><span>Saldo na data de referência</span><Money minor={account.balanceMinor} /></div>
      <Link className="text-link" to="/demo/movimentacoes">Ver movimentações da amostra <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>; })}</div>
    <div className="account-explainer"><ShieldCheck size={23} aria-hidden="true" /><div><h2>As contas são suas. A amostra é fictícia.</h2><p>Nenhum banco está conectado. Cadastro, arquivamento e integração com dados reais não estão disponíveis nesta demonstração.</p></div></div>
  </>;
}
