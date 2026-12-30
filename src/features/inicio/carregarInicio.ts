import { supabase } from '../../lib/supabase';
import { carregarIdentificacoes } from '../access-approvals/services/identificacao';
import type { Database } from '../../types/database';
import { periodRange } from '../deliveries/deliveryList';

type Tabelas = Database['public']['Tables'];
export type MotoristaDoInicio = Pick<Tabelas['motoristas']['Row'], 'id' | 'nome' | 'veiculo_tipo' | 'veiculo_modelo' | 'veiculo_placa' | 'status' | 'latitude_atual' | 'longitude_atual' | 'localizacao_atualizada_em'>;
export type RotaDoInicio = Pick<Tabelas['rotas_planejadas']['Row'], 'id' | 'motorista_id' | 'status' | 'configuracao_navegacao'>;
export interface Frota { motoristas: MotoristaDoInicio[]; rotas: RotaDoInicio[] }
export interface PendenciaDaEquipe { id: string; titulo: string; texto: string }

/** Motoristas ativos e as rotas da semana que ainda não terminaram. */
export async function carregarFrota(empresa: string): Promise<Frota> {
  const [motoristas, rotas] = await Promise.all([
    supabase.from('motoristas')
      .select('id,nome,veiculo_tipo,veiculo_modelo,veiculo_placa,status,latitude_atual,longitude_atual,localizacao_atualizada_em')
      .eq('empresa_id', empresa).eq('ativo', true).order('nome'),
    supabase.from('rotas_planejadas').select('id,motorista_id,status,configuracao_navegacao')
      .eq('empresa_id', empresa).in('status', ['planejada', 'em_execucao'])
      .gte('created_at', periodRange('7d').start).order('created_at', { ascending: false }),
  ]);
  if (motoristas.error) throw motoristas.error;
  if (rotas.error) throw rotas.error;
  return { motoristas: motoristas.data as MotoristaDoInicio[], rotas: rotas.data as RotaDoInicio[] };
}

/** Quem pediu para entrar na equipe ou enviou veículo para análise. */
export async function carregarPendenciasEquipe(empresa: string): Promise<PendenciaDaEquipe[]> {
  const [pedidos, veiculos, identificacoes] = await Promise.all([
    supabase.from('solicitacoes_acesso').select('user_id,status').eq('empresa_id', empresa).in('status', ['pendente', 'rejeitado']),
    supabase.from('veiculos_motoristas').select('user_id,marca,modelo').eq('empresa_id', empresa).eq('status_analise', 'pendente'),
    carregarIdentificacoes(empresa),
  ]);
  if (pedidos.error) throw pedidos.error;
  if (veiculos.error) throw veiculos.error;
  const com = (status: string) => new Set(pedidos.data.filter(p => p.status === status).map(p => p.user_id));
  const entrando = com('pendente'), recusados = com('rejeitado');
  const semCnh = (id: string) => entrando.has(id) && identificacoes.get(id)?.cnh === null; // cadastro pela metade não conta
  const ids = [...new Set([...entrando, ...veiculos.data.map(v => v.user_id).filter(id => !recusados.has(id))])].filter(id => !semCnh(id));
  if (!ids.length) return [];
  const perfis = await supabase.from('perfis_usuarios').select('id,nome').in('id', ids);
  if (perfis.error) throw perfis.error;
  return ids.map(id => {
    const nome = identificacoes.get(id)?.nome || perfis.data.find(p => p.id === id)?.nome || 'Um motorista';
    const veiculo = veiculos.data.find(v => v.user_id === id);
    const enviado = veiculo && `${veiculo.marca} ${veiculo.modelo}`.trim();
    return {
      id,
      titulo: entrando.has(id) ? `${nome} quer entrar na equipe` : `${nome} enviou um veículo`,
      texto: enviado ? `${enviado}, esperando análise` : 'Ainda não enviou o veículo',
    };
  });
}
