import { Link } from 'react-router';

const STRIPES = ['polygon(65% 56%, 100% 56%, 100% 67%)', 'polygon(78% 56%, 100% 56%, 100% 63.5%)', 'polygon(86% 56%, 100% 56%, 100% 60.5%)'];

export function CourseTile({ course, to, badge, children }) {
  const [section, subject] = course.name.includes(' · ') ? course.name.split(' · ') : [null, course.name];
  const color = course.color ?? '#1a73e8';
  const mix = (percent, base) => `color-mix(in srgb, ${color} ${percent}%, ${base})`;

  return (
    <article
      className="relative aspect-square w-full overflow-hidden rounded-full border-[3px] bg-white transition-shadow hover:shadow-card-hover"
      style={{ borderColor: color }}
    >
      <div className="absolute inset-x-0 top-0 h-[56%]" style={{ backgroundColor: color }} aria-hidden="true" />
      {STRIPES.map((clipPath) => (
        <div key={clipPath} className="absolute inset-0" style={{ clipPath, backgroundColor: mix(14, 'transparent') }} aria-hidden="true" />
      ))}
      <div className="absolute inset-x-0 top-[8%] flex h-[46%] flex-col items-center text-white">
        <span
          className="flex aspect-square w-[27%] items-center justify-center rounded-[28%] bg-white text-4xl font-extrabold"
          style={{ color, boxShadow: `9px 4px 0 4px ${mix(88, 'black')}` }}
          aria-hidden="true"
        >
          {subject.charAt(0).toUpperCase()}
        </span>
        <p className="mt-[3%] max-w-[70%] truncate font-serif text-lg leading-tight">{course.teacherName ?? 'Docente'}</p>
        <p className="max-w-[80%] truncate text-3xl leading-tight font-black tracking-tight">{subject}</p>
      </div>
      <div className="absolute inset-x-[14%] top-[58%] bottom-[8%] flex flex-col items-center text-center" style={{ color }}>
        {section && <p className="max-w-full truncate text-2xl leading-tight font-extrabold">{section}</p>}
        <p className="font-mono text-sm tracking-wide text-zinc-400">{course.studentCount} estudiantes</p>
        {badge && <div className="mt-1 flex justify-center">{badge}</div>}
        {children && <div className="relative z-20 mt-auto flex justify-center gap-6">{children}</div>}
      </div>
      <Link
        to={to}
        className="absolute inset-0 z-10 rounded-full focus-visible:ring-4 focus-visible:ring-brand-300 focus-visible:outline-none"
        aria-label={`Abrir ${subject}${section ? ` · ${section}` : ''}`}
      />
    </article>
  );
}
