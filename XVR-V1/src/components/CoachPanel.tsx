
import { memo } from 'react';
import type { AppData, User } from '../types';

type Props = {
  data: AppData;
  user: User;
  setActive: (s: string) => void;
};

type CoachAction = {
  id: string;
  title: string;
  desc: string;
  icon: string;
  group: string;
  accent?: string;
};

function CoachPanel({ data, user, setActive }: Props) {
  const juniors = data.players.filter(p => p.ageGroup === 'نوجوانان');
  const kids = data.players.filter(p => p.ageGroup === 'خردسالان');

  const activePlayers = data.players.filter(p => p.status === 'فعال');
  const injuredPlayers = data.players.filter(p => p.status === 'مصدوم');

  const unpaidPayments = data.payments.filter(
    p => p.status === 'پرداخت‌نشده'
  );

  const waitingEquipment = data.equipment.filter(
    e => e.status === 'در انتظار'
  );

  const actions: CoachAction[] = [
    {
      id: 'players',
      title: 'مدیریت بازیکنان',
      desc: 'افزودن، ویرایش و بررسی پرونده بازیکنان',
      icon: '♟',
      group: 'مدیریت تیم'
    },
    {
      id: 'players',
      title: 'وضعیت بازیکنان',
      desc: 'بررسی بازیکنان فعال، غیرفعال و مصدوم',
      icon: '🩺',
      group: 'مدیریت تیم'
    },
    {
      id: 'players',
      title: 'ترکیب تیم',
      desc: 'مشاهده و مدیریت فهرست بازیکنان',
      icon: '⚽',
      group: 'مدیریت تیم'
    },
    {
      id: 'training',
      title: 'برنامه تمرین',
      desc: 'تنظیم جلسات و برنامه هفتگی',
      icon: '◷',
      group: 'مدیریت فنی'
    },
    {
      id: 'training',
      title: 'حضور و غیاب',
      desc: 'ثبت و بررسی حضور بازیکنان',
      icon: '☑',
      group: 'مدیریت فنی'
    },
    {
      id: 'training',
      title: 'سوابق تمرینی',
      desc: 'مشاهده جلسات تمرین ثبت‌شده',
      icon: '🏃',
      group: 'مدیریت فنی'
    },
    {
      id: 'tactics',
      title: 'استودیو تاکتیک',
      desc: 'ساخت آرایش، پاس و حرکت بازیکنان',
      icon: '⌁',
      group: 'مدیریت فنی',
      accent: 'gold'
    },
    {
      id: 'tactics',
      title: 'آرشیو تاکتیکی',
      desc: 'مشاهده و مدیریت سناریوهای ذخیره‌شده',
      icon: '📋',
      group: 'مدیریت فنی'
    },
    {
      id: 'matches',
      title: 'مدیریت مسابقات',
      desc: 'ثبت مسابقات و نتایج',
      icon: '🏆',
      group: 'مسابقات'
    },
    {
      id: 'matches',
      title: 'گزارش مسابقات',
      desc: 'مرور نتایج و عملکرد بازی‌ها',
      icon: '📊',
      group: 'مسابقات'
    },
    {
      id: 'statistics',
      title: 'تحلیل عملکرد',
      desc: 'بررسی آمار و وضعیت تیم',
      icon: '▥',
      group: 'تحلیل و گزارش'
    },
    {
      id: 'statistics',
      title: 'گزارش وضعیت تیم',
      desc: 'نمای کلی عملکرد باشگاه',
      icon: '📈',
      group: 'تحلیل و گزارش'
    },
    {
      id: 'payments',
      title: 'مدیریت پرداخت‌ها',
      desc: 'بررسی سوابق پرداخت بازیکنان',
      icon: '💳',
      group: 'امور باشگاه'
    },
    {
      id: 'payments',
      title: 'مطالبات باشگاه',
      desc: 'بررسی پرداخت‌های ثبت‌نشده',
      icon: '🧾',
      group: 'امور باشگاه'
    },
    {
      id: 'videos',
      title: 'آرشیو ویدیوها',
      desc: 'مدیریت ویدیوهای آموزشی و مسابقات',
      icon: '🎬',
      group: 'امور باشگاه'
    },
    {
      id: 'announcements',
      title: 'ابلاغیه‌های تیم',
      desc: 'ارسال اطلاعیه برای اعضای باشگاه',
      icon: '📢',
      group: 'ارتباطات'
    },
    {
      id: 'messenger',
      title: 'مرکز پیام‌رسان',
      desc: 'گفتگوی زنده با اعضای تیم',
      icon: '✉',
      group: 'ارتباطات',
      accent: 'gold'
    },
    {
      id: 'settings',
      title: 'مرکز پشتیبان‌گیری',
      desc: 'خروجی و بازیابی اطلاعات باشگاه',
      icon: '💾',
      group: 'سیستم'
    }
  ];

  const groups = [
    'مدیریت تیم',
    'مدیریت فنی',
    'مسابقات',
    'تحلیل و گزارش',
    'امور باشگاه',
    'ارتباطات',
    'سیستم'
  ];

  const summaries = [
    {
      title: 'بازیکنان فعال',
      value: activePlayers.length,
      icon: '⚽',
      desc: `از ${data.players.length} بازیکن ثبت‌شده`
    },
    {
      title: 'بازیکنان مصدوم',
      value: injuredPlayers.length,
      icon: '🩺',
      desc: 'نیازمند بررسی وضعیت'
    },
    {
      title: 'تمرین‌های ثبت‌شده',
      value: data.trainings.length,
      icon: '🏃',
      desc: 'جلسات تمرینی باشگاه'
    },
    {
      title: 'مسابقات ثبت‌شده',
      value: data.matches.length,
      icon: '🏆',
      desc: 'سوابق مسابقات'
    },
    {
      title: 'سناریوهای تاکتیکی',
      value: data.tactics.length,
      icon: '♟',
      desc: 'طرح‌های ذخیره‌شده'
    },
    {
      title: 'پرداخت‌های معوق',
      value: unpaidPayments.length,
      icon: '💳',
      desc: 'موارد نیازمند پیگیری'
    },
    {
      title: 'تجهیزات در انتظار',
      value: waitingEquipment.length,
      icon: '👕',
      desc: 'موارد تحویل‌نشده'
    },
    {
      title: 'اطلاعیه‌ها',
      value: data.announcements.length,
      icon: '📢',
      desc: 'اطلاعیه‌های ثبت‌شده'
    }
  ];

  return (
    <section className="page-content coach-console">

      <div className="page-head">
        <div>
          <div className="eyebrow">
            VERJA HEAD COACH COMMAND CENTER
          </div>
          <h1>اتاق فرمان مربی</h1>
          <p>
            خوش آمدید {user.name}؛ مرکز مدیریت و هدایت فنی ورجا
          </p>
        </div>

        <span className="status good">
          دسترسی مربی
        </span>
      </div>

      <div className="coach-hero">
        <div>
          <span className="eyebrow">
            VERJA PERFORMANCE SUITE
          </span>
          <h2>فرماندهی هوشمند باشگاه</h2>
          <p>
            از مدیریت بازیکنان تا تاکتیک، تمرین، مسابقات،
            ارتباطات و گزارش‌های باشگاه؛ همه در یک مرکز.
          </p>

          <button
            className="coach-primary-action"
            onClick={() => setActive('players')}
          >
            ورود به مدیریت تیم ←
          </button>
        </div>

        <div className="coach-emblem">♛</div>
      </div>

      <div className="coach-kpis">
        <div>
          <b>{data.players.length}</b>
          <span>کل بازیکنان</span>
        </div>
        <div>
          <b>{juniors.length}</b>
          <span>نوجوانان</span>
        </div>
        <div>
          <b>{kids.length}</b>
          <span>خردسالان</span>
        </div>
        <div>
          <b>{data.tactics.length}</b>
          <span>سناریوی تاکتیکی</span>
        </div>
      </div>

      <section className="coach-dashboard-section">
        <div className="coach-section-heading">
          <div>
            <span className="eyebrow">LIVE CLUB OVERVIEW</span>
            <h2>وضعیت باشگاه</h2>
          </div>
        </div>

        <div className="coach-stat-grid">
          {summaries.map(item => (
            <div className="coach-stat-card" key={item.title}>
              <span className="coach-stat-icon">{item.icon}</span>
              <b>{item.value}</b>
              <strong>{item.title}</strong>
              <small>{item.desc}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="coach-dashboard-section">
        <div className="coach-section-heading">
          <div>
            <span className="eyebrow">QUICK OPERATIONS</span>
            <h2>عملیات سریع</h2>
            <p>دسترسی مستقیم به ابزارهای مدیریتی</p>
          </div>
        </div>

        <div className="coach-quick-grid">
          <button onClick={() => setActive('players')}>
            <span>♟</span>
            <b>بازیکنان</b>
            <small>مدیریت ترکیب</small>
          </button>

          <button onClick={() => setActive('training')}>
            <span>◷</span>
            <b>تمرین جدید</b>
            <small>برنامه تمرینی</small>
          </button>

          <button onClick={() => setActive('matches')}>
            <span>🏆</span>
            <b>مسابقه</b>
            <small>مدیریت بازی‌ها</small>
          </button>

          <button onClick={() => setActive('tactics')}>
            <span>⌁</span>
            <b>تاکتیک</b>
            <small>طراحی آرایش</small>
          </button>

          <button onClick={() => setActive('announcements')}>
            <span>📢</span>
            <b>اطلاعیه</b>
            <small>ارسال خبر</small>
          </button>

          <button onClick={() => setActive('messenger')}>
            <span>✉</span>
            <b>پیام‌رسان</b>
            <small>ارتباط با تیم</small>
          </button>
        </div>
      </section>

      {groups.map(group => (
        <section className="coach-dashboard-section" key={group}>
          <div className="coach-section-heading">
            <h2>{group}</h2>
          </div>

          <div className="coach-action-grid">
            {actions
              .filter(action => action.group === group)
              .map(action => (
                <button
                  key={action.title}
                  className={`coach-action ${
                    action.accent === 'gold' ? 'gold-action' : ''
                  }`}
                  onClick={() => setActive(action.id)}
                >
                  <strong>{action.icon}</strong>

                  <span>
                    <b>{action.title}</b>
                    <small>{action.desc}</small>
                  </span>

                  <i>←</i>
                </button>
              ))}
          </div>
        </section>
      ))}

      <div className="coach-note">
        <b>یادآوری مدیریتی</b>
        <p>
          تمام آمار این داشبورد از اطلاعات ثبت‌شده باشگاه خوانده می‌شوند.
          هیچ بازیکن، پرداخت، مسابقه یا فعالیت آزمایشی به اطلاعات واقعی
          اضافه نمی‌شود.
        </p>
      </div>

    </section>
  );
}

export default memo(CoachPanel)
