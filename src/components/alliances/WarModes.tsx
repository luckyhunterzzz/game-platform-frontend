import { useState } from 'react';

export const modes = [
  {"code":"SKYFIRE","name":{"ru":"Небесное пламя","en":"Skyfire"},"description":{"ru":"Атакующие драконы становятся сильнее","en":"Attacking dragons are more powerful"}},
  {"code":"RUSH_ATTACK","name":{"ru":"Стремительная атака","en":"Rush Attack"},"description":{"ru":"Все герои: очень быстрая мана","en":"All heroes: very fast mana"}},
  {"code":"WAR_EQUALIZER","name":{"ru":"Боевое равенство","en":"War Equalizer"},"description":{"ru":"Каждые 3 хода: все статус-эффекты снимаются","en":"Every 3 turns: status effects removed"}},
  {"code":"ARROW_BARRAGE","name":{"ru":"Град стрел","en":"Arrow Barrage"},"description":{"ru":"При активации: атакующие теряют 25% текущего здоровья","en":"When activated: attackers lose 25% current HP"}},
  {"code":"ATTACK_BOOST","name":{"ru":"Бонус к атаке","en":"Attack Boost"},"description":{"ru":"Нарастающий бонус атаки для защитников (неснимаемый)","en":"Scaling attack buff for defenders (undispellable)"}},
  {"code":"UNDEAD_HORDE","name":{"ru":"Орда зомби","en":"Undead Horde"},"description":{"ru":"Каждые 5 ходов появляются скелеты-прислужники","en":"Every 5 turns: skeletal minions"}},
  {"code":"BLOODY_BATTLE","name":{"ru":"Кровавая война","en":"Bloody Battle"},"description":{"ru":"Нельзя лечиться и воскрешаться","en":"No healing / revival"}},
  {"code":"CLOVERFIELD","name":{"ru":"Поле клевера","en":"Cloverfield"},"description":{"ru":"Шанс применить особый навык дважды","en":"Chance to cast special skill twice"}},
  {"code":"ANCIENT_TERROR","name":{"ru":"Древний ужас","en":"Ancient Terror"},"description":{"ru":"При активации: атакующие / защитники получают +10 / +20 Безумия","en":"When activated: attackers / defenders get +10 / +20 insanity"}},
];

export function ModeBadge({ code,ru }: { code: string | null; ru: boolean }) {
  const [open,setOpen] = useState(false);
  const mode = modes.find(m => m.code === code);
  const lang = ru ? 'ru' : 'en';
  if (!mode) return <span className="text-xs opacity-70">{ru ? 'Режим не указан' : 'No mode'}</span>;
  return <div className="relative">
    <button type="button" className="group flex items-center gap-2 text-sm" aria-expanded={open}
      onClick={() => setOpen(!open)} onBlur={() => setOpen(false)} onKeyDown={e => { if (e.key==='Escape') setOpen(false); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="size-9 object-contain" src={'/war-modes/'+mode.code.toLowerCase()+'.png'} alt="" />
      {mode.name[lang]}
      <span role="tooltip" className={`absolute left-0 top-full z-20 w-52 rounded-xl bg-slate-900 p-3 text-left text-xs text-white shadow-xl group-hover:block ${open?'block':'hidden'}`}>
        {mode.description[lang]}
      </span>
    </button>
  </div>;
}

export function ModePicker({ ru, value }: { ru: boolean; value?: string | null }) {
  return <fieldset className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-3">
    <legend className="mb-2">{ru ? 'Режим войны' : 'War mode'}</legend>
    {modes.map(m => <label key={m.code} className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] p-2 text-xs has-checked:border-blue-500 has-checked:bg-blue-500/10 focus-within:ring">
      <input className="sr-only" type="radio" name="mode" value={m.code} defaultChecked={m.code===value} required />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="size-8 object-contain" src={'/war-modes/'+m.code.toLowerCase()+'.png'} alt="" />
      {m.name[ru?'ru':'en']}
    </label>)}
  </fieldset>;
}
