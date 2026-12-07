import {usePreferences} from '../../components/preferences';
/** Optional presentation of already-authorized values, never a financial status. */
export function ProgressSupport({kind, target, current, needsReview}: {kind: 'goal'|'project'; target: unknown; current: unknown; needsReview: boolean}) {
  const {experience, hidden} = usePreferences();
  if (!experience.motivation) return null;
  const known = typeof target === 'string' && /^(0|[1-9][0-9]*)$/.test(target) && typeof current === 'string' && /^(0|[1-9][0-9]*)$/.test(current);
  const ratio = known && BigInt(target as string) > 0n ? (BigInt(current as string) * 100n) / BigInt(target as string) : null;
  const label = kind === 'goal' ? 'Quanto já foi guardado para a meta' : 'Consumo líquido em relação ao orçamento';
  return <section className="progress-support" aria-label="Apoio visual opcional"><h3>{label}</h3><p>Você pode revisar seu planejamento no seu ritmo.</p>
    {hidden ? <p>Progresso visual oculto no modo discreto.</p> : needsReview || ratio === null ? <p>Proporção não demonstrada. Consulte os valores e os avisos de revisão.</p> : <><progress aria-label={label} max={100} value={Number(ratio > 100n ? 100n : ratio)}/>{kind === 'goal' && ratio >= 25n && <p className="progress-milestone">{ratio >= 100n ? 'Meta alcançada! 🎉' : `Você passou de ${ratio >= 75n ? 75 : ratio >= 50n ? 50 : 25}% da meta.`}</p>}<p>{ratio.toString()}% nesta proporção. Não é comprovação de pagamento, dinheiro disponível ou conclusão de objetivo.</p></>}
  </section>;
}
