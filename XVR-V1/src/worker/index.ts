interface User {
  id: string;
  name: string;
  nickname?: string;
  role: string;
  playerId?: string;
  captainRank?: number;
  isOwner?: boolean;
  pin: string;
}

interface SafeUser {
  id: string;
  name: string;
  nickname?: string;
  role: string;
  playerId?: string;
  captainRank?: number;
  isOwner?: boolean;
}

interface Message {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}
const users: User[] = [
  {
    id: "coach01",
    name: "آقای نصرتی",
    nickname: "سرمربی",
    role: "coach",
    pin: "8264"
  },
  {
    id: "p01",
    name: "امیرعلی رضاییان",
    nickname: "بست پلیر",
    role: "captain",
    playerId: "p01",
    captainRank: 2,
    pin: "4827"
  },
  {
    id: "p02",
    name: "سامیار زندی",
    nickname: "تانک مرکز",
    role: "captain",
    playerId: "p02",
    captainRank: 1,
    pin: "6159"
  },
  {
    id: "p03",
    name: "حسام قربانی",
    nickname: "موشک‌زن",
    role: "captain",
    playerId: "p03",
    captainRank: 3,
    pin: "7304"
  },
  {
    id: "p04",
    name: "احسان قربانی",
    nickname: "نیم‌وجبی جادویی",
    role: "player",
    playerId: "p04",
    pin: "2961"
  },
  {
    id: "p05",
    name: "علیرضا داداش‌پور",
    nickname: "غول دفاع",
    role: "player",
    playerId: "p05",
    pin: "8542"
  },
  {
    id: "p06",
    name: "یاسین همراهی",
    nickname: "ستاره کوچک",
    role: "player",
    playerId: "p06",
    pin: "1738"
  },
  {
    id: "p07",
    name: "امیررضا کردورکانه",
    nickname: "پدافند کوچولو",
    role: "player",
    playerId: "p07",
    pin: "9406"
  },
  {
    id: "p08",
    name: "حسام کردورکانه",
    nickname: "باتجربه قوی",
    role: "player",
    playerId: "p08",
    pin: "5283"
  },
  {
    id: "p09",
    name: "پویان ظرافتی",
    nickname: "فرفره طلایی",
    role: "player",
    playerId: "p09",
    pin: "3617"
  },
  {
    id: "p10",
    name: "پارسا ظرافتی",
    nickname: "دینامیت",
    role: "player",
    playerId: "p10",
    pin: "7049"
  },
  {
    id: "p11",
    name: "مهدی لطفی",
    nickname: "دیوار خاموش",
    role: "player",
    playerId: "p11",
    pin: "2195"
  },
  {
    id: "p12",
    name: "مبین محمدی",
    nickname: "ستاره کوچولو",
    role: "player",
    playerId: "p12",
    pin: "6831"
  },
  {
    id: "p13",
    name: "سامیار جواهری",
    nickname: "پرحرف کوچیک",
    role: "player",
    playerId: "p13",
    pin: "4570"
  },
  {
    id: "p14",
    name: "ارسلان ترکاشوند",
    nickname: "سنگر دفاعی",
    role: "player",
    playerId: "p14",
    pin: "8924"
  },
  {
    id: "p15",
    name: "محمدمهدی احمدی",
    nickname: "شاه‌مهره",
    role: "player",
    playerId: "p15",
    pin: "1463"
  },
  {
    id: "p16",
    name: "امیررضا رجبی",
    nickname: "تخس طلایی",
    role: "player",
    playerId: "p16",
    pin: "9752"
  },
  {
    id: "p17",
    name: "محمد علی محمدی",
    nickname: "جادوگر چپ‌پا",
    role: "player",
    playerId: "p17",
    pin: "5308"
  }
];
