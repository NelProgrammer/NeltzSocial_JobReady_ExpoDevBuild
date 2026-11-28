import thaboRaw from '../../assets/qa/thabo_full_resume.json';
import leratoRaw from '../../assets/qa/lerato_sales_resume.json';
import { Storage } from '../utils/storage';
import { createLocalProfileRecord } from '@jobready/core';

const QA_BOOTSTRAP_KEY = 'neltz_jobready_qa_resume_fixtures_v1';
const ALICE_ID = 'prof_demo_1';
const BOB_ID = 'prof_demo_2';
const MASTER_ID = 'res_1790539140287';
const LERATO_ID = 'res_1786099657696';

const TARGETED_VISIBILITY: Record<string, boolean> = {
  pd_contact_phone: false,
  exp_job_2: false,
  section_hobbies: false,
  skills_Soft: false,
  skills_soft: false,
};

const MAIN_UI = {
  TechFormat: 'list',
  SoftFormat: 'list',
  NameCase: 'title',
  Layout: 'professional',
  isMain: true,
  visibility_flags: {},
  ContactSeparator: 'dot',
};

const TARGETED_UI = {
  TechFormat: 'comma',
  SoftFormat: 'comma',
  NameCase: 'upper',
  Layout: 'professional',
  isMain: false,
  visibility_flags: TARGETED_VISIBILITY,
  visibility: TARGETED_VISIBILITY,
  ContactSeparator: 'pipe',
};

/** Seeds Alice/Thabo and Bob/Lerato for QA suites after `pm clear` (offline APK). */
export async function bootstrapResumeFixturesIfNeeded(profiles: any[]): Promise<any[] | null> {
  if (process.env.NODE_ENV === 'test') return null;
  const done = await Storage.get(QA_BOOTSTRAP_KEY);
  if (done) return null;

  const onlyGuest =
  profiles.length === 1 && profiles[0]?.isGuest;
  const hasAlice = profiles.some((p) => p.id === ALICE_ID || p.name === 'Alice');
  if (!onlyGuest && hasAlice) {
    await Storage.set(QA_BOOTSTRAP_KEY, true);
    return null;
  }
  if (!onlyGuest) return null;

  const thabo = { ...(thaboRaw as any), id: MASTER_ID, visibility: { ...TARGETED_VISIBILITY } };
  const lerato = { ...(leratoRaw as any), id: LERATO_ID };
  const now = Date.now();

  const alice = { ...createLocalProfileRecord('Alice', {}, {}), id: ALICE_ID, name: 'Alice' };
  const bob = { ...createLocalProfileRecord('Bob', {}, {}), id: BOB_ID, name: 'Bob' };

  await Storage.set(QA_BOOTSTRAP_KEY, true);
  await Storage.set(Storage.KEYS.PROFILES, [alice, bob]);
  await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, ALICE_ID);

  await Storage.saveResumeData(ALICE_ID, MASTER_ID, thabo);
  await Storage.saveMeta(ALICE_ID, [{ id: MASTER_ID, name: 'Thabo Master CV', lastModified: now }]);
  await Storage.saveUiSettings(ALICE_ID, MASTER_ID, MAIN_UI);
  await Storage.saveUiSettings(ALICE_ID, 'targeted_sales', TARGETED_UI);

  await Storage.saveResumeData(BOB_ID, LERATO_ID, lerato);
  await Storage.saveMeta(BOB_ID, [{ id: LERATO_ID, name: 'Lerato Sales CV', lastModified: now }]);
  await Storage.saveUiSettings(BOB_ID, LERATO_ID, MAIN_UI);

  return [alice, bob];
}