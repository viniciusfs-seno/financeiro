import {render,screen} from '@testing-library/react';
import {expect,test} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {Preview} from './OperationHost';
import type {Prepared} from './client';
import {terms} from './test-fixtures';
test('review displays the actual decision, reason and due, without claiming payment or settlement',()=>{const p:Prepared={intent:{command:'C08',args:{},title:'Abatimento'},args:{p_reason:'Redução real do fornecedor'},expected:{space_revision:'1',series_revision:'1',occurrence_revision:'1'},review:{version:'1',command:'C08',arguments:{},context:{timezone:'UTC',financial_day:'2028-01-31'},dependencies:{proposal:{terms,due_after_minor:'4000',effective_after_minor:'4000',intent_after:'active',additions:[],releases:[]}}}};render(<PreferencesProvider><Preview prepared={p}/></PreferencesProvider>);expect(screen.getByRole('heading',{name:'Abater obrigação'})).toBeInTheDocument();expect(screen.getByText('Motivo: Redução real do fornecedor')).toBeInTheDocument();expect(screen.getByText(/Devido após esta decisão/)).toHaveTextContent('40,00');expect(screen.queryByText('Integralmente atendida')).not.toBeInTheDocument();});
