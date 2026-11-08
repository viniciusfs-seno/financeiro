import {useEffect, useState} from 'react';
import {useProtectedOperations, hasProtectedOperation} from './protection';

interface InstallPrompt extends Event {prompt: () => Promise<void>; userChoice: Promise<{outcome: string}>;}
/** Public UI only. Never stores financial responses or controls financial success. */
export function PwaStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [waiting, setWaiting] = useState(false), [failed, setFailed] = useState(false);
  const [install, setInstall] = useState<InstallPrompt | null>(null), [installed, setInstalled] = useState(() => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?: boolean}).standalone === true), [help, setHelp] = useState(false);
  const protectedOperation = useProtectedOperations();
  useEffect(() => {
    const updateNetwork = () => setOnline(navigator.onLine);
    const offer = (event: Event) => {event.preventDefault(); setInstall(event as InstallPrompt);};
    const complete = () => {setInstall(null); setInstalled(true);};
    const beforeClose = (event: BeforeUnloadEvent) => {if (hasProtectedOperation()) {event.preventDefault(); event.returnValue = '';}};
    window.addEventListener('online', updateNetwork); window.addEventListener('offline', updateNetwork);
    window.addEventListener('beforeinstallprompt', offer); window.addEventListener('appinstalled', complete); window.addEventListener('beforeunload', beforeClose);
    return () => {window.removeEventListener('online', updateNetwork); window.removeEventListener('offline', updateNetwork); window.removeEventListener('beforeinstallprompt', offer); window.removeEventListener('appinstalled', complete); window.removeEventListener('beforeunload', beforeClose);};
  }, []);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let active = true; let dispose = () => {};
    void navigator.serviceWorker.register('/service-worker.js', {scope: '/', updateViaCache: 'none'}).then(registration => {
      if (!active) return;
      const workers = new Set<ServiceWorker>();
      const installedWorkers = new WeakSet<ServiceWorker>();
      const check = (event?: Event) => {if (active) {setWaiting(!!registration.waiting);const worker=event?.target as ServiceWorker | undefined;if(worker?.state==='redundant'&&!installedWorkers.has(worker))setFailed(true);else if(worker?.state==='installed'||worker?.state==='activated'){installedWorkers.add(worker);setFailed(false);}}};
      const observe = () => {check(); const worker = registration.installing; if (worker && !workers.has(worker)) {workers.add(worker); worker.addEventListener('statechange', check);}};
      registration.addEventListener('updatefound', observe); observe();
      dispose = () => {registration.removeEventListener('updatefound', observe); for (const worker of workers) worker.removeEventListener('statechange', check);};
    }).catch(() => {if (active) setFailed(true);});
    return () => {active = false; dispose();};
  }, []);
  async function requestInstall() {if (!install) return; const prompt = install; setInstall(null); try {await prompt.prompt(); await prompt.userChoice;} catch {setHelp(true);}}
  return <aside className="pwa-status" aria-label="Conexão e instalação">
    {protectedOperation && <p role="status">Há um pedido em andamento ou preservado nesta sessão. Conclua ou recupere o pedido antes de fechar. Um fechamento forçado pode perder essa recuperação.</p>}
    {!online && <p role="status">Sem conexão. Os dados em memória podem estar desatualizados. Nenhuma operação será enviada automaticamente na reconexão.</p>}
    {waiting && <p role="status">Atualização disponível. {protectedOperation ? 'Conclua ou recupere o pedido original antes de fechar a aplicação.' : 'Depois de concluir suas tarefas, feche todas as abas do Financeiro e reabra para atualizar.'} Não recarregamos sua sessão automaticamente.</p>}
    {failed && <p role="status">A instalação offline está indisponível neste navegador. A aplicação online continua disponível.</p>}
    {!installed && <button className="text-button" onClick={() => install ? void requestInstall() : setHelp(v => !v)}>{install ? 'Instalar Financeiro' : 'Como instalar o Financeiro'}</button>}
    {help && <p>No navegador compatível, use Instalar aplicativo ou Adicionar à Tela de Início no menu ou em Compartilhar. A disponibilidade depende do navegador e sistema. Instalar não autoriza notificações nem pagamentos.</p>}
  </aside>;
}
