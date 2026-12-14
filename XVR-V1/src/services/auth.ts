import type {Role,User} from '../types'
const permissions:Record<Role,string[]> = {
 admin:['*'],
 coach:['*'],
 captain:['dashboard','players','profile','training','matches','tactics','videos','announcements','statistics','messenger'],
 player:['dashboard','profile','training','matches','payments','tactics','videos','announcements','messenger']
}
export function can(user:User|null,module:string){return !!user&&(permissions[user.role].includes('*')||permissions[user.role].includes(module))}
export function roleLabel(role:Role){return ({admin:'مالک سامانه',coach:'سرمربی',captain:'کاپیتان',player:'بازیکن'} as const)[role]}
