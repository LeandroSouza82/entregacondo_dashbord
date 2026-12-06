import assert from 'node:assert/strict';
export async function testVehicleFleetRepair(db,read){
 const sql=read('supabase/migrations/20261029214904_sync_approved_vehicle_fleet.sql');
 const repair=sql.slice(sql.indexOf('-- Corrige somente projeções'),sql.lastIndexOf('COMMIT;'));
 assert.ok(repair.startsWith('-- Corrige somente projeções'));
 await db.query('BEGIN');
 try{
  await db.query(`UPDATE public.veiculos_motoristas SET marca=repeat('M',100),modelo=repeat('N',100),status_analise='aprovado' WHERE user_id='cccccccc-cccc-cccc-cccc-cccccccccccc';
   UPDATE public.motoristas SET veiculo_modelo='Modelo antigo',veiculo_placa='OLD1A23' WHERE id='c1000000-0000-0000-0000-000000000001';
   INSERT INTO public.motoristas(empresa_id,user_id,nome,telefone,veiculo_modelo,veiculo_placa) VALUES
    ('11111111-1111-1111-1111-111111111111','99999999-9999-9999-9999-999999999999','Pendente','000','Não aprovado','PEN1A23');`);
  const before=(await db.query("SELECT to_jsonb(m) as value FROM public.motoristas m WHERE id<>'c1000000-0000-0000-0000-000000000001' ORDER BY id")).rows;
  const vehicleBefore=(await db.query('SELECT to_jsonb(v) as value FROM public.veiculos_motoristas v ORDER BY id')).rows;
  await db.query(repair);
  const row=(await db.query("SELECT veiculo_tipo,veiculo_modelo,veiculo_placa FROM public.motoristas WHERE id='c1000000-0000-0000-0000-000000000001'")).rows[0];
  assert.deepEqual(row,{veiculo_tipo:'carro',veiculo_modelo:'M'.repeat(100)+' '+'N'.repeat(100),veiculo_placa:'ABC1D23'});
  assert.deepEqual((await db.query("SELECT to_jsonb(m) as value FROM public.motoristas m WHERE id<>'c1000000-0000-0000-0000-000000000001' ORDER BY id")).rows,before);
  assert.deepEqual((await db.query('SELECT to_jsonb(v) as value FROM public.veiculos_motoristas v ORDER BY id')).rows,vehicleBefore);
  const first=(await db.query('SELECT to_jsonb(m) as value FROM public.motoristas m ORDER BY id')).rows;
  await db.query(repair);
  assert.deepEqual((await db.query('SELECT to_jsonb(m) as value FROM public.motoristas m ORDER BY id')).rows,first);
  console.log('Approved-vehicle repair: pending vehicles and other companies preserved; long names retained; repeated repair is idempotent.');
 } finally {await db.query('ROLLBACK');}
}
