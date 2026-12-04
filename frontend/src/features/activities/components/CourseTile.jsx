import { Link } from 'react-router';
import { Users } from 'lucide-react';

/** Tarjeta de curso en forma de píldora: borde del color de la materia y contenido centrado. */
export function CourseTile({ course, to, badge, children }) {
  const [section, subject] = course.name.includes(' · ') ? course.name.split(' · ') : [null, course.name];
  const color = course.color ?? '#1a73e8';

  return (
    <article
      className="relative flex flex-col items-center rounded-[9999px] border-[6px] bg-white px-16 py-7 text-center transition-shadow hover:shadow-card-hover"
      style={{ borderColor: color }}
    >
      <span
        className="flex size-14 items-center justify-center rounded-2xl border-[3px] text-2xl font-bold"
        style={{ borderColor: color, color, backgroundColor: `${color}14` }}
        aria-hidden="true"
      >
        {subject.charAt(0).toUpperCase()}
      </span>
      {section && <p className="mt-2 text-xs font-semibold tracking-[0.2em] text-zinc-500 uppercase">{section}</p>}
      <Link
        to={to}
        className="mt-2 block max-w-full truncate text-2xl leading-tight font-extrabold text-zinc-900 after:absolute after:inset-0 after:rounded-[9999px] hover:underline"
      >
        {subject}
      </Link>
      <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-600">
        <Users className="size-4" /> {course.studentCount} estudiantes
      </p>
      {badge && <div className="relative mt-2 flex justify-center">{badge}</div>}
      {children && <div className="relative mt-3 flex justify-center gap-1">{children}</div>}
    </article>
  );
}
