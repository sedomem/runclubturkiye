// Firestore güvenlik kuralı testleri (Firebase Emulator gerekir):  npm run test:rules
const { test, before, after, beforeEach } = require('node:test');
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where } = require('firebase/firestore');

let env;
const SUPER = { email: 'sedomem@gmail.com', email_verified: true };
const ctx = {
  superOk: () => env.authenticatedContext('super', SUPER).firestore(),
  superUnverified: () => env.authenticatedContext('super2', { email: 'sedomem@gmail.com', email_verified: false }).firestore(),
  ga1: () => env.authenticatedContext('ga1').firestore(),
  ga2: () => env.authenticatedContext('ga2').firestore(),
  u1: () => env.authenticatedContext('u1').firestore(),
  u2: () => env.authenticatedContext('u2').firestore(),
  anon: () => env.unauthenticatedContext().firestore(),
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rc',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'users/ga1'), { role: 'groupadmin', clubId: 'ga1' });
    await setDoc(doc(db, 'users/ga2'), { role: 'groupadmin', clubId: 'ga2' });
    await setDoc(doc(db, 'users/u1'), { role: 'member' });
    await setDoc(doc(db, 'users/u2'), { role: 'member' });
    await setDoc(doc(db, 'clubs/ga1'), { name: 'A', adminUid: 'ga1' });
    await setDoc(doc(db, 'clubs/ga2'), { name: 'B', adminUid: 'ga2' });
    await setDoc(doc(db, 'clubs/closed1'), { name: 'Kapalı', open: false, adminUid: 'ga1' });
    await setDoc(doc(db, 'events/e1'), { title: 'E1', groupAdminUid: 'ga1' });
    await setDoc(doc(db, 'events/e2'), { title: 'E2', groupAdminUid: 'ga2' });
    await setDoc(doc(db, 'rsvps/e1_u1'), { eventId: 'e1', userId: 'u1', userEmail: 'u1@x.com' });
    await setDoc(doc(db, 'rsvps/e2_u2'), { eventId: 'e2', userId: 'u2', userEmail: 'u2@x.com' });
    await setDoc(doc(db, 'memberships/ga1_u1'), { uid: 'u1', userId: 'u1', clubId: 'ga1', status: 'pending' });
    await setDoc(doc(db, 'memberships/ga2_u2'), { uid: 'u2', userId: 'u2', clubId: 'ga2', status: 'pending' });
    await setDoc(doc(db, 'raceResults/r1'), { userId: 'u1', clubId: 'ga1' });
    await setDoc(doc(db, 'raceResults/r2'), { userId: 'u2', clubId: 'ga2' });
    await setDoc(doc(db, 'club_races/cr2'), { clubId: 'ga2', name: 'X' });
  });
});

// ── S1 ──
test('S1: doğrulanmamış e-postalı "süper admin" yazamaz', async () => {
  await assertFails(setDoc(doc(ctx.superUnverified(), 'banners/b1'), { t: 1 }));
  await assertSucceeds(setDoc(doc(ctx.superOk(), 'banners/b1'), { t: 1 }));
});

// ── S2: kulüp kapsamı ──
test('S2: GA başka kulübün üyeliğini okuyamaz/onaylayamaz, kendi kulübününkini yapabilir', async () => {
  await assertFails(getDoc(doc(ctx.ga1(), 'memberships/ga2_u2')));
  await assertFails(updateDoc(doc(ctx.ga1(), 'memberships/ga2_u2'), { status: 'approved' }));
  await assertSucceeds(getDoc(doc(ctx.ga1(), 'memberships/ga1_u1')));
  await assertSucceeds(updateDoc(doc(ctx.ga1(), 'memberships/ga1_u1'), { status: 'approved' }));
  await assertSucceeds(getDocs(query(collection(ctx.ga1(), 'memberships'), where('clubId', '==', 'ga1'))));
});
test('S2: GA başka kulübün yarışını yazamaz/silemez, kendininkini yazar', async () => {
  await assertFails(updateDoc(doc(ctx.ga1(), 'club_races/cr2'), { name: 'Y' }));
  await assertFails(deleteDoc(doc(ctx.ga1(), 'club_races/cr2')));
  await assertFails(addDoc(collection(ctx.ga1(), 'club_races'), { clubId: 'ga2', name: 'Z' }));
  await assertSucceeds(addDoc(collection(ctx.ga1(), 'club_races'), { clubId: 'ga1', name: 'Z' }));
});
test('S2: GA başka kulübün etkinlik katılımcı/RSVP kayıtlarına erişemez', async () => {
  await assertFails(getDoc(doc(ctx.ga1(), 'rsvps/e2_u2')));
  await assertSucceeds(getDoc(doc(ctx.ga1(), 'rsvps/e1_u1')));
  await assertFails(setDoc(doc(ctx.ga1(), 'events/e2/attendees/u2'), { checkedIn: true }));
  await assertSucceeds(setDoc(doc(ctx.ga1(), 'events/e1/attendees/u1'), { checkedIn: true }));
  await assertSucceeds(getDocs(query(collection(ctx.ga1(), 'rsvps'), where('eventId', '==', 'e1'))));
  await assertFails(getDocs(query(collection(ctx.ga1(), 'rsvps'), where('eventId', '==', 'e2'))));
});
test('S2: GA başka kulübün yarış sonuçlarını okuyamaz', async () => {
  await assertFails(getDoc(doc(ctx.ga1(), 'raceResults/r2')));
  await assertSucceeds(getDoc(doc(ctx.ga1(), 'raceResults/r1')));
  await assertSucceeds(getDoc(doc(ctx.u1(), 'raceResults/r1')));
  await assertFails(getDoc(doc(ctx.u1(), 'raceResults/r2')));
});
test('S2: etkinlik oluşturma/düzenleme kendi adı altında', async () => {
  await assertSucceeds(addDoc(collection(ctx.ga1(), 'events'), { title: 'T', groupAdminUid: 'ga1' }));
  await assertFails(addDoc(collection(ctx.ga1(), 'events'), { title: 'T', groupAdminUid: 'ga2' }));
  await assertSucceeds(updateDoc(doc(ctx.ga1(), 'events/e1'), { title: 'Yeni' }));
  await assertFails(updateDoc(doc(ctx.ga1(), 'events/e2'), { title: 'Yeni' }));
});

// ── S3: üyelik ──
test('S3: üye açık kulübe approved, kapalı kulübe yalnız pending ile katılır; kimlik biçimi zorunlu', async () => {
  const d = (c, s) => ({ uid: 'u1', userId: 'u1', clubId: c, status: s });
  await assertSucceeds(setDoc(doc(ctx.u1(), 'memberships/ga2_u1'), d('ga2', 'approved')));
  await assertFails(setDoc(doc(ctx.u1(), 'memberships/closed1_u1'), d('closed1', 'approved')));
  await assertSucceeds(setDoc(doc(ctx.u1(), 'memberships/closed1_u1'), d('closed1', 'pending')));
  await assertFails(setDoc(doc(ctx.u1(), 'memberships/ga1_u2'), { uid: 'u1', userId: 'u1', clubId: 'ga1', status: 'pending' }));
});
test('S3: GA, kendi uid\'siyle sahte "gaUid_hedef" üyeliği oluşturup profil okuyamaz', async () => {
  await assertFails(setDoc(doc(ctx.ga1(), 'memberships/ga1_u2'), { uid: 'ga1', userId: 'ga1', clubId: 'ga1', status: 'pending' }));
  await assertFails(getDoc(doc(ctx.ga1(), 'users/u2')));
});

// ── S4: push ──
test('S4: GA yalnız kendi kulübüne push gönderebilir', async () => {
  const p = (cid) => ({ title: 't', body: 'b', target: 'club', targetRole: '', targetClubId: cid, status: 'pending', createdAt: 1 });
  await assertSucceeds(addDoc(collection(ctx.ga1(), 'pushNotifications'), p('ga1')));
  await assertFails(addDoc(collection(ctx.ga1(), 'pushNotifications'), p('ga2')));
  await assertFails(addDoc(collection(ctx.ga1(), 'pushNotifications'), p('')));
  await assertSucceeds(addDoc(collection(ctx.superOk(), 'pushNotifications'), { title: 't', body: 'b', target: 'all', status: 'pending' }));
  await assertFails(addDoc(collection(ctx.u1(), 'pushNotifications'), { title: 't', body: 'b', target: 'all', status: 'pending' }));
});

// ── S5: kimlik taklidi ──
test('S5: gönderi/yorum yazarı taklit edilemez', async () => {
  await assertFails(addDoc(collection(ctx.u1(), 'posts'), { userUid: 'u2', text: 'x' }));
  await assertSucceeds(addDoc(collection(ctx.u1(), 'posts'), { userUid: 'u1', text: 'x' }));
  await assertFails(addDoc(collection(ctx.u1(), 'blog_comments'), { authorUid: 'u2', text: 'x' }));
  await assertSucceeds(addDoc(collection(ctx.u1(), 'blog_comments'), { authorUid: 'u1', text: 'x' }));
});

// ── Gerileme: değişmemesi gerekenler ──
test('Regresyon: kullanıcı rolünü değiştiremez; kendi profilini günceller; herkese açık okumalar çalışır', async () => {
  await assertFails(updateDoc(doc(ctx.u1(), 'users/u1'), { role: 'groupadmin' }));
  await assertSucceeds(updateDoc(doc(ctx.u1(), 'users/u1'), { totalKm: 5, clubId: 'ga1' }));
  await assertSucceeds(getDoc(doc(ctx.anon(), 'clubs/ga1')));
  await assertSucceeds(getDoc(doc(ctx.anon(), 'events/e1')));
  await assertFails(getDoc(doc(ctx.u1(), 'users/u2')));
});
test('Regresyon: üye kendi RSVP kaydını oluşturur/siler, başkasınınkini silemez', async () => {
  await assertSucceeds(setDoc(doc(ctx.u2(), 'rsvps/e1_u2'), { eventId: 'e1', userId: 'u2' }));
  await assertSucceeds(deleteDoc(doc(ctx.u2(), 'rsvps/e1_u2')));
  await assertFails(deleteDoc(doc(ctx.u2(), 'rsvps/e1_u1')));
});

// ── S7: anonim yazma yüzeyleri ──
test('S7: iletişim formu yalnızca beklenen alanlarla ve boyutla yazılır', async () => {
  const ok = { name: 'A', email: 'a@x.com', subject: 's', message: 'm', read: false, createdAt: 1 };
  await assertSucceeds(addDoc(collection(ctx.anon(), 'contactMessages'), ok));
  await assertFails(addDoc(collection(ctx.anon(), 'contactMessages'), { ...ok, extra: 1 }));
  await assertFails(addDoc(collection(ctx.anon(), 'contactMessages'), { ...ok, message: 'x'.repeat(5001) }));
  await assertFails(addDoc(collection(ctx.anon(), 'contactMessages'), { ...ok, read: true }));
});
test('S7: kulüp başvurusu yalnızca giriş yapmış, kendi uid\'siyle ve pending olarak', async () => {
  const a = { name: 'A', email: 'a@x.com', phone: '1', city: 'İzmir', clubName: 'K', uid: 'u1', status: 'pending', createdAt: 1 };
  await assertSucceeds(addDoc(collection(ctx.u1(), 'applications'), a));
  await assertFails(addDoc(collection(ctx.anon(), 'applications'), a));
  await assertFails(addDoc(collection(ctx.u1(), 'applications'), { ...a, status: 'approved' }));
  await assertFails(addDoc(collection(ctx.u1(), 'applications'), { ...a, uid: 'u2' }));
});
test('S7: bülten ve hata günlüğü', async () => {
  await assertSucceeds(setDoc(doc(ctx.anon(), 'newsletter/a_x_com'), { email: 'a@x.com', subscribedAt: 1 }));
  await assertFails(setDoc(doc(ctx.anon(), 'newsletter/b'), { email: 'yok', subscribedAt: 1 }));
  await assertSucceeds(addDoc(collection(ctx.anon(), 'client_errors'), { msg: 'e', ua: 'u', path: '/', ts: 1 }));
  await assertFails(addDoc(collection(ctx.anon(), 'client_errors'), { msg: 'x'.repeat(601), ua: 'u', path: '/', ts: 1 }));
});
