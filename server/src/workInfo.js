import { getSetting, setSetting } from './settings.js';

const KEY = 'work_info.open'; // '1' = open; missing = closed

export const getWorkInfo = (db, config) => ({ open: getSetting(db, KEY) === '1', deadline: config.workDeadline });
export const setWorkInfoOpen = (db, open) => setSetting(db, KEY, open ? '1' : '0');
