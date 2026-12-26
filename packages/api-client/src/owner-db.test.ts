import { ownerRoutes } from '@vetpulse/validation'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { migrateFixture } from './test-database'
import { test, expect } from 'vitest'
test('owner permissions and scheduling on migrated PostgreSQL', async () => {
  const db = new PGlite({ extensions: { btree_gist } })
  try {
    await migrateFixture(db)
    expect(
      (
        await db.query(
          "select has_function_privilege('authenticated','public.owner_api_v1(uuid,uuid,text,uuid,jsonb,uuid)','execute') as allowed",
        )
      ).rows,
    ).toEqual([{ allowed: false }])
    const id = () => crypto.randomUUID()
    const actor = id(),
      admin = id(),
      vet = id(),
      other = id(),
      clinic = id(),
      second = id(),
      pet = id(),
      another = id(),
      foreign = id(),
      owner = id(),
      thread = id(),
      record = id()
    const login = (user: string) =>
      "select set_config('request.jwt.claims','" +
      JSON.stringify({
        sub: user,
        session_id: user,
        aal: user === admin ? 'aal2' : 'aal1',
      }) +
      "',false);"
    await db.exec(`
insert into auth.users(id,invited_at,email_confirmed_at) select unnest(array['${actor}','${admin}','${vet}','${other}']::uuid[]),now(),now();
insert into auth.sessions(id,user_id,aal) select id,id,case when id='${admin}' then 'aal2' else 'aal1' end from auth.users;
insert into platform_admins(user_id) values('${admin}');
${login(admin)}
select activate_owner('${actor}'),activate_owner('${other}');
insert into clinics(id,name,trial_start,trial_end) select unnest(array['${clinic}','${second}']::uuid[]),'Clinic',now()-interval '1 day',now()+interval '1 day';
insert into clinic_settings(clinic_id,display_name) select id,name from clinics;
insert into clinic_members(clinic_id,user_id,role) select id,'${admin}','CLINIC_ADMIN' from clinics;
insert into clinic_members(clinic_id,user_id,role) values('${clinic}','${vet}','VET');
insert into pet_owners(id,clinic_id,first_name,last_name) values('${owner}','${clinic}','A','B'),('${second}','${second}','A','B');
begin;
insert into pets(id,clinic_id,name,species,primary_owner_id,notes) values
 ('${pet}','${clinic}','Max','cat','${owner}','secret'),('${another}','${clinic}','Sam','dog','${owner}',null),('${foreign}','${second}','Max','cat','${second}',null);
insert into pet_owner_links(id,clinic_id,pet_id,owner_id) select id,clinic_id,id,primary_owner_id from pets;
commit;
${login(admin)}
select verify_owner_link('${clinic}','${actor}','${pet}','proof');
select verify_owner_link('${second}','${other}','${foreign}','proof');
insert into conversations(id,clinic_id,owner_id,pet_id,channel) values('${thread}','${clinic}','${owner}','${pet}','IN_APP');
insert into messages(clinic_id,conversation_id,kind,body) values('${clinic}','${thread}','NOTE','secret');
insert into medical_records(id,clinic_id,pet_id,author,status,revision) values('${record}','${clinic}','${pet}','${vet}','FINALIZED',1);
${login(vet)}
select release_owner_summary('${clinic}','medicalRecords','${record}',1,'approved');
`)
    async function api(
      op: keyof typeof ownerRoutes,
      q: object = {},
      target: string | null = null,
      user: string = actor,
      key: string = id(),
      session: string = user,
    ) {
      const result = await db.query<{ r: { data?: unknown; error?: string } }>(
        'select owner_api_v1($1,$2,$3,$4,$5,$6) r',
        [user, session, op, target, q, key],
      )
      const r = result.rows[0]!.r
      if (!r.error) ownerRoutes[op].output.parse(r.data)
      return r
    }
    await db.exec(login(actor))
    await expect(db.exec(`select activate_owner('${actor}')`)).rejects.toThrow()
    await expect(
      db.exec(
        `select verify_owner_link('${clinic}','${actor}','${another}','forged')`,
      ),
    ).rejects.toThrow()
    await db.exec(
      `update auth.users set email_confirmed_at=null where id='${actor}'`,
    )
    expect(await api('pets')).toEqual({ error: 'forbidden' })
    await db.exec(
      `update auth.users set email_confirmed_at=now() where id='${actor}'`,
    )
    expect(await api('pets', {}, null, admin)).toEqual({ error: 'forbidden' })
    expect(await api('pets', {}, null, actor, id(), other)).toEqual({
      error: 'forbidden',
    })
    expect(await api('pet', {}, another)).toEqual({ error: 'not_found' })
    expect(await api('pet', {}, foreign)).toEqual({ error: 'not_found' })
    expect(await api('medicalRecords', {}, pet, other)).toEqual({
      error: 'not_found',
    })
    expect(await api('medicalRecords', {}, pet)).toMatchObject({
      data: { items: [{ summary: 'approved' }] },
    })
    await db.exec('update medical_records set revision=2')
    expect(await api('medicalRecords', {}, pet)).toMatchObject({
      data: { items: [] },
    })
    expect(await api('vaccinations', {}, pet)).toMatchObject({
      data: { items: [] },
    })
    expect(await api('messages', {}, thread, other)).toEqual({
      error: 'not_found',
    })
    expect(await api('sendMessage', { body: 'test' }, thread, other)).toEqual({
      error: 'not_found',
    })
    const key = id()
    const sent = await api('sendMessage', { body: 'hello' }, thread, actor, key)
    expect(sent).toMatchObject({ data: { body: 'hello' } })
    expect(
      await api('sendMessage', { body: 'hello' }, thread, actor, key),
    ).toEqual(sent)
    expect(
      await api('sendMessage', { body: 'changed' }, thread, actor, key),
    ).toEqual({ error: 'conflict' })
    expect(await api('messages', {}, thread)).toMatchObject({
      data: { items: [{ body: 'hello' }] },
    })
    expect(await api('conversations')).toMatchObject({
      data: { items: [{ id: thread }] },
    })
    expect(await api('notifications')).toMatchObject({ data: { items: [] } })
    await db.exec(
      login(admin) +
        `select verify_owner_link('${clinic}','${actor}','${another}','proof');`,
    )
    const page = ownerRoutes.pets.output.parse(
      (await api('pets', { limit: 1 })).data,
    )
    expect(page.nextCursor).toBeTruthy()
    const next = ownerRoutes.pets.output.parse(
      (await api('pets', { limit: 1, cursor: page.nextCursor })).data,
    )
    expect(next.items[0]!.id).not.toBe(page.items[0]!.id)
    expect(next.nextCursor).toBeNull()
    expect(await api('hospitals', { clinicId: second })).toMatchObject({
      data: { items: [] },
    })
    expect(await api('bookingOptions', {}, clinic)).toMatchObject({
      data: { vets: [{ id: vet }] },
    })
    expect(await api('bookingOptions', {}, second)).toEqual({
      error: 'not_found',
    })
    const prefs = ownerRoutes.preferences.output.parse(
      (await api('preferences')).data,
    )
    expect(
      await api('updatePreferences', { ...prefs, push: true }),
    ).toMatchObject({ data: { push: true } })
    expect(await api('updatePreferences', prefs)).toEqual({ error: 'conflict' })
    const profile = ownerRoutes.profile.output.parse(
      (await api('profile')).data,
    )
    expect(
      await api('updateProfile', { ...profile, displayName: 'Alice' }),
    ).toMatchObject({ data: { displayName: 'Alice' } })
    const phone = { id: id(), platform: 'ios', token: 'private', active: true }
    const registered = ownerRoutes.registerDevice.output.parse(
      (await api('registerDevice', phone)).data,
    )
    const refreshed = ownerRoutes.registerDevice.output.parse(
      (
        await api('registerDevice', {
          ...phone,
          ...registered,
          active: false,
          token: 'new',
        })
      ).data,
    )
    expect(refreshed.active).toBe(false)
    const removal = { updatedAt: refreshed.updatedAt }
    expect(await api('removeDevice', removal, phone.id, other)).toEqual({
      error: 'conflict',
    })
    expect(await api('removeDevice', removal, phone.id)).toEqual({
      data: { id: phone.id },
    })
    const typeId = (
      await db.query<{ id: string }>(
        'select id from appointment_types where clinic_id=$1 limit 1',
        [clinic],
      )
    ).rows[0]!.id
    const visit = {
      typeId,
      vetId: vet,
      petId: pet,
      startsAt:
        new Date(Date.now() + 86400000).toISOString().slice(0, 10) +
        'T10:00:00Z',
      reason: 'check',
    }
    expect(await api('requestAppointment', visit)).toEqual({
      error: 'conflict',
    })
    await db.exec(`insert into veterinarian_schedules(clinic_id,vet_id,weekday,opens,closes)
select '${clinic}',v,d,'09:00','17:00' from generate_series(1,7)d cross join unnest(array[null,'${vet}']::uuid[]) v;`)
    const pending = ownerRoutes.requestAppointment.output.parse(
      (await api('requestAppointment', visit)).data,
    )
    expect(await api('appointments')).toMatchObject({ data: { items: [] } })
    await db.exec(
      login(admin) +
        `select review_owner_request('${clinic}','${pending.id}',true);`,
    )
    const booked = ownerRoutes.appointments.output.parse(
      (await api('appointments')).data,
    ).items[0]!
    expect(booked.status).toBe('SCHEDULED')
    expect(await api('appointment', {}, booked.id, other)).toEqual({
      error: 'not_found',
    })
    expect(await api('requestAppointment', visit)).toEqual({
      error: 'conflict',
    })
    await db.exec(
      login(admin) +
        `select verify_owner_link('${second}','${other}','${foreign}',null);
    select verify_owner_link('${second}','${actor}','${foreign}','new proof');`,
    )
    expect(
      ownerRoutes.hospitals.output.parse((await api('hospitals')).data).items,
    ).toHaveLength(2)
    expect(await api('pets', {}, null, other)).toEqual({ error: 'forbidden' })
    await db.exec(`update pets set archived=true where id='${foreign}';`)
    expect(await api('pets', { clinicId: second })).toMatchObject({
      data: { items: [{ archived: true }] },
    })
    await db.exec(`update clinics set trial_end=now()-interval '1 hour';`)
    expect(await api('sendMessage', { body: 'hello' }, thread)).toEqual({
      error: 'forbidden',
    })
    expect(await api('requestAppointment', visit)).toEqual({
      error: 'forbidden',
    })
    await db.exec(
      login(admin) +
        `select verify_owner_link('${clinic}','${actor}','${pet}',null);`,
    )
    expect(await api('pet', {}, pet)).toEqual({ error: 'not_found' })
    await db.exec(
      "update vetpulse_private.owner_limits set hits=60,minute=date_trunc('minute',now())",
    )
    expect(await api('pets')).toEqual({ error: 'rate_limited' })
  } finally {
    await db.close()
  }
}, 60000)
