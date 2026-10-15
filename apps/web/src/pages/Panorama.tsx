import { ArrowDownLeft, ArrowUpRight, ArrowRight, Landmark, Sprout, Plus, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Snapshot, MovementView } from '../data/demo';
import { Money, MovementList, PageHeader } from '../components/ui';

export function Panorama({ snapshot, onSelect, onNew }: { snapshot: Snapshot; onSelect: (entry: MovementView) => void; onNew: () => void }) {
  return <><PageHeader title="Panorama" subtitle="Um olhar tranquilo para as suas contas." />
    <div className="overview-grid">
      <section className="balance-hero" aria-labelledby="balance-heading">
        <div className="hero-top"><span className="hero-label" id="balance-heading">Saldo nas contas</span><span className="hero-date">14 OUT 2026 · AMOSTRA</span></div>
        <div className="hero-balance"><Money minor={snapshot.balanceMinor} /></div>
        <p className="hero-caption">Seu dinheiro distribuído em {snapshot.accounts.length} contas de demonstração.</p>
        <div className="hero-footer"><span><Check size={15} aria-hidden="true" /> Até a data de referência</span><Link to="/demo/contas">Ver contas <ArrowRight size={15} aria-hidden="true" /></Link></div>
      </section>
      <section className="panel month-summary" aria-labelledby="month-heading">
        <div className="section-heading"><h2 id="month-heading">Outubro, até aqui</h2><span className="quiet-tag">01–14 OUT</span></div>
        <div className="summary-line"><span className="soft-icon received"><ArrowDownLeft size={20} aria-hidden="true" /></span><div><p>Recebido no período</p><Money minor={snapshot.incomeMinor} /></div></div>
        <div className="summary-line"><span className="soft-icon spent"><ArrowUpRight size={20} aria-hidden="true" /></span><div><p>Gasto no período</p><Money minor={snapshot.expenseMinor} /></div></div>
        <p className="summary-footnote">Aberturas e transferências ficam fora deste resumo.</p>
      </section>
    </div>
    <div className="content-grid">
      <section className="panel recent-panel" aria-labelledby="recent-heading"><div className="section-heading"><div><h2 id="recent-heading">O que passou por aqui</h2><p className="small-muted">Suas movimentações mais recentes na amostra.</p></div><Link className="text-link" to="/demo/movimentacoes">Ver todas <ArrowRight size={16} aria-hidden="true" /></Link></div>
        <MovementList movements={snapshot.movements} onSelect={onSelect} />
      </section>
      <aside className="overview-aside"><section className="panel accounts-preview"><div className="section-heading"><h2>Onde está o dinheiro</h2></div>
        {snapshot.accounts.map((account, i) => { const Icon = i === 0 ? Landmark : Sprout; return <div className="account-preview" key={account.id}><span className="soft-icon neutral"><Icon size={20} aria-hidden="true" /></span><div><span>{account.name}</span><Money minor={account.balanceMinor} /></div></div>; })}
        <Link className="text-link" to="/demo/contas">Conhecer minhas contas <ArrowRight size={16} aria-hidden="true" /></Link>
      </section><section className="gentle-note"><span className="note-mark" aria-hidden="true">↗</span><h2>Um registro de cada vez.</h2><p>Experimente anotar uma movimentação. É só uma simulação, no seu ritmo.</p><button className="text-link" onClick={onNew}><Plus size={17} aria-hidden="true" /> Experimentar lançamento</button></section></aside>
    </div>
    <p className="page-footnote">Um espaço para dar clareza ao presente. Sem previsões ou obrigações nesta amostra.</p>
  </>;
}
