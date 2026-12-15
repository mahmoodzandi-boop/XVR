export type Role = 'admin' | 'coach' | 'captain' | 'player'
export type PlayerStatus = 'فعال' | 'غیرفعال' | 'مصدوم'
export interface User { id:string; name:string; role:Role; playerId?:string; nickname?:string; captainRank?:number }
export interface Player {
 id:string; name:string; nickname:string; ageGroup:'نوجوانان'|'خردسالان'; captainRank?:number;
 jersey:number; phone:string; birthDate:string; position:string; status:PlayerStatus;
 joinedAt:string; notes:string; photo?:string;
}
export interface Training { id:string; title:string; date:string; time:string; location:string; kind:string; notes:string; attendance:string[] }
export interface Match { id:string; opponent:string; date:string; venue:string; competition:string; ourScore:number|null; theirScore:number|null; scorers:string[]; notes:string }
export interface Payment { id:string; playerId:string; amount:number; month:string; date:string; status:'پرداخت‌شده'|'پرداخت‌نشده'; note:string }
export interface Announcement { id:string; title:string; body:string; date:string }
export interface Video { id:string; title:string; category:string; url:string; description:string }
export interface Equipment { id:string; playerId:string; item:string; size:string; status:'تحویل‌شده'|'در انتظار'; date:string; note:string }
export interface Tactic { id:string; name:string; formation:string; description:string; positions:{playerId:string;x:number;y:number}[]; marks?:{id:string;kind:'pass'|'run'|'line';x1:number;y1:number;x2:number;y2:number}[] }
export interface Activity { id:string; text:string; date:string }
export interface Club { name:string; season:string; venue:string; phone:string; description:string }
export interface AppData {
 players:Player[]; trainings:Training[]; matches:Match[]; payments:Payment[]; announcements:Announcement[];
 videos:Video[]; equipment:Equipment[]; tactics:Tactic[]; activities:Activity[]; club:Club;
}
