import React from 'react';

/** « Toute la classe » ou des élèves choisis. `value` : null (toute la classe) ou la liste des comptes cochés. */
const Students = ({ members, value, onChange }) => {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 text-[13px] font-medium text-label-2">Pour</legend>
      <div className="flex flex-wrap gap-x-5">
        {[[true, 'Toute la classe'], [false, 'Élèves choisis']].map(([all, label]) => (
          <label key={label} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              className="h-5 w-5 accent-current"
              checked={(value === null) === all}
              disabled={!all && !members.length}
              onChange={() => onChange(all ? null : [])}
            />
            {label}
          </label>
        ))}
      </div>
      {value ? (
        <ul className="mt-1 max-h-56 divide-y divide-line/70 overflow-y-auto rounded-xl bg-fill/10 px-3" aria-label="Élèves">
          {members.map((m) => (
            <li key={m.user_id}>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-current" checked={value.includes(m.user_id)} onChange={() => toggle(m.user_id)} />
                <span className="min-w-0 break-words">{m.name}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      {!members.length ? <p className="text-[13px] text-label-2">Aucun élève n’a encore rejoint cette classe avec son compte.</p> : null}
    </fieldset>
  );
};

/** « Awa et Modou », « Awa, Modou et 3 autres ». */
export const nameList = (names) =>
  names.length <= 3
    ? names.join(', ').replace(/, ([^,]*)$/, ' et $1')
    : `${names.slice(0, 2).join(', ')} et ${names.length - 2} autres`;

export default Students;
