import type {AppData,User} from '../types'
import {seedData} from './seed'
const DATA_KEY='xvr.data.v2',USER_KEY='xvr.session.v2',TOKEN_KEY='xvr.token.v1'
export function loadData():AppData{
 try{const raw=localStorage.getItem(DATA_KEY);if(raw){const saved=JSON.parse(raw);return {...structuredClone(seedData),...saved,players:Array.isArray(saved.players)?saved.players:structuredClone(seedData.players)}}}catch{console.warn('XVR local data could not be read.')}
 // Migrate roster-only data; never carry fabricated sample records from V1.1.
 localStorage.removeItem('xvr.data.v1')
 return structuredClone(seedData)
}
export function saveData(data:AppData){localStorage.setItem(DATA_KEY,JSON.stringify(data))}
export function getSession():User|null{return null}
export function setSession(_user:User|null){localStorage.removeItem(USER_KEY)}
export function getToken(){return localStorage.getItem(TOKEN_KEY)||''}
export function setToken(token:string|null){token?localStorage.setItem(TOKEN_KEY,token):localStorage.removeItem(TOKEN_KEY)}
export function exportData(data:AppData){const blob=new Blob([JSON.stringify({version:2,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`xvr-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url)}
export async function importData(file:File):Promise<AppData>{const parsed=JSON.parse(await file.text());const d=parsed.data??parsed;const keys=['players','trainings','matches','payments','announcements','videos','equipment','tactics','activities','club'];if(!d||keys.some(k=>!(k in d)))throw new Error('ساختار فایل پشتیبان معتبر نیست.');return d as AppData}

