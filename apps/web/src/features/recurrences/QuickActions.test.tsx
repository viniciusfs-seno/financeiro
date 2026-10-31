import {render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {expect,test} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {RecurrenceOperationHost} from './OperationHost';
import {QuickActions} from './QuickActions';
import {ids,snapshot,stubRpc} from './test-fixtures';
test('opening the quick menu makes its actions next in keyboard order; Escape restores the toggle',async()=>{const user=userEvent.setup(),rpc=stubRpc();render(<MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={()=>{}}><QuickActions rpc={rpc} snapshot={snapshot}/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter>);await user.click(screen.getByRole('button',{name:'Ações rápidas',exact:true}));await user.tab();expect(screen.getByRole('button',{name:'Criar recorrência'})).toHaveFocus();await user.keyboard('{Escape}');expect(screen.queryByRole('navigation',{name:'Ações rápidas no celular'})).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Ações rápidas',exact:true})).toHaveFocus();});
