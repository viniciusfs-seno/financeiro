import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,expect,it,vi} from 'vitest';
import {PwaStatus} from './Pwa';
import {useOperationProtection} from './protection';
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();Reflect.deleteProperty(navigator,'serviceWorker');});
function Pending({blocked}:{blocked:boolean}){useOperationProtection(blocked);return null;}
it('a permissão de instalação só é solicitada por ação explícita, nunca notificações',async()=>{const prompt=vi.fn(async()=>{}),permission=vi.fn();vi.stubGlobal('Notification',{requestPermission:permission});render(<PwaStatus/>);const offer=new Event('beforeinstallprompt',{cancelable:true});Object.assign(offer,{prompt,userChoice:Promise.resolve({outcome:'accepted'})});act(()=>{window.dispatchEvent(offer);});expect(offer.defaultPrevented).toBe(true);expect(prompt).not.toHaveBeenCalled();await userEvent.setup().click(screen.getByRole('button',{name:'Instalar Financeiro'}));expect(prompt).toHaveBeenCalledTimes(1);expect(permission).not.toHaveBeenCalled();});
it('sem suporte há instruções e navegação normal, sem prometer instalação universal',async()=>{render(<PwaStatus/>);await userEvent.setup().click(screen.getByRole('button',{name:'Como instalar o Financeiro'}));expect(screen.getByText(/A disponibilidade depende do navegador e sistema/)).toBeVisible();});
it('aplicação já aberta em modo standalone não oferece instalação repetida',()=>{vi.spyOn(window,'matchMedia').mockReturnValue({matches:true} as MediaQueryList);render(<PwaStatus/>);expect(screen.queryByRole('button',{name:/instalar/i})).not.toBeInTheDocument();});
it('offline e reconexão não enviam comandos nem recarregam a página',()=>{const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const online=vi.spyOn(navigator,'onLine','get');render(<PwaStatus/>);online.mockReturnValue(false);act(()=>{window.dispatchEvent(new Event('offline'));});expect(screen.getByText(/Sem conexão/)).toBeVisible();online.mockReturnValue(true);act(()=>{window.dispatchEvent(new Event('online'));});expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();expect(fetch).not.toHaveBeenCalled();});
it('atualização espera o fechamento natural; pedido pendente impede unload normal',async()=>{
 vi.stubEnv('PROD',true);const installing=new EventTarget(),waiting={postMessage:vi.fn()},registration=Object.assign(new EventTarget(),{waiting,installing});const register=vi.fn(async()=>registration);
 Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register}});
 const view=render(<><Pending blocked/><PwaStatus/></>);await screen.findByText(/Atualização disponível/);
 expect(register).toHaveBeenCalledWith('/service-worker.js',{scope:'/',updateViaCache:'none'});expect(screen.getByText(/Conclua ou recupere o pedido original antes de fechar/)).toBeVisible();
 const blocked=new Event('beforeunload',{cancelable:true});fireEvent(window,blocked);expect(blocked.defaultPrevented).toBe(true);expect(waiting.postMessage).not.toHaveBeenCalled();
 view.rerender(<><Pending blocked={false}/><PwaStatus/></>);await waitFor(()=>expect(screen.queryByText(/Há um pedido em andamento/)).not.toBeInTheDocument());const allowed=new Event('beforeunload',{cancelable:true});fireEvent(window,allowed);expect(allowed.defaultPrevented).toBe(false);expect(screen.getByText(/feche todas as abas/)).toBeVisible();expect(waiting.postMessage).not.toHaveBeenCalled();
});
it('falha assíncrona de instalação é informada e listeners são retirados ao desmontar',async()=>{
 vi.stubEnv('PROD',true);const worker=Object.assign(new EventTarget(),{state:'installing'}),registration=Object.assign(new EventTarget(),{waiting:null,installing:worker});const remove=vi.spyOn(worker,'removeEventListener');Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register:vi.fn(async()=>registration)}});
 const view=render(<PwaStatus/>);await act(async()=>{});act(()=>{worker.state='redundant';worker.dispatchEvent(new Event('statechange'));});expect(screen.getByText(/A instalação offline está indisponível/)).toBeVisible();view.unmount();expect(remove).toHaveBeenCalledWith('statechange',expect.any(Function));
});
it('aposentadoria normal de worker instalado não anuncia falha de instalação',async()=>{
 vi.stubEnv('PROD',true);const worker=Object.assign(new EventTarget(),{state:'installing'}),registration=Object.assign(new EventTarget(),{waiting:null,installing:worker});Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register:vi.fn(async()=>registration)}});render(<PwaStatus/>);await act(async()=>{});act(()=>{worker.state='installed';worker.dispatchEvent(new Event('statechange'));worker.state='redundant';worker.dispatchEvent(new Event('statechange'));});expect(screen.queryByText(/A instalação offline está indisponível/)).not.toBeInTheDocument();
});
