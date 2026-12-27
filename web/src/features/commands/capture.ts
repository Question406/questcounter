type Project = { id: number; name: string };
const two = (n: number) => String(n).padStart(2, "0");
const civil = (d: Date) =>
  [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join("-");
function shift(now: Date, n: number) {
  return civil(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12),
  );
}
function numberCN(word: string) {
  if (/^\d+$/.test(word)) return Number(word);
  const value = word.replaceAll("两", "二").replaceAll("兩", "二");
  const digit = (v: string) => "零一二三四五六七八九".indexOf(v);
  if (value.includes("十")) {
    const [t, u] = value.split("十");
    return (t ? digit(t) : 1) * 10 + (u ? digit(u) : 0);
  }
  return digit(value);
}

// Interpret explicit time phrases locally. Unknown text stays in the editable title.
export function parseCapture(
  raw: string,
  projects: Project[],
  now = new Date(),
) {
  let title = raw.trim(),
    projectId = 0,
    day = "",
    time = "",
    invalid = false;
  const sorted = [...projects].sort((a, b) => b.name.length - a.name.length);
  for (const p of sorted) {
    const label = ["#" + p.name, "[" + p.name + "]", "【" + p.name + "】"].find(
      (mark) => {
        const i = title.toLowerCase().indexOf(mark.toLowerCase());
        return (
          i >= 0 &&
          (!mark.startsWith("#") ||
            !/[a-z0-9_-]/i.test(title[i + mark.length] || ""))
        );
      },
    );
    if (label) {
      projectId = p.id;
      const index = title.toLowerCase().indexOf(label.toLowerCase());
      title = title.slice(0, index) + " " + title.slice(index + label.length);
      break;
    }
  }
  if (!projectId) {
    const matches = sorted.filter((p) => {
      const i = title.toLowerCase().indexOf(p.name.toLowerCase());
      return (
        p.name.length >= 2 &&
        i >= 0 &&
        !/[a-z0-9]/i.test(title[i - 1] || "") &&
        !/[a-z0-9]/i.test(title[i + p.name.length] || "")
      );
    });
    if (matches.length === 1 && matches[0]) projectId = matches[0].id;
  }
  const relative =
    /\bin\s+(\d+)\s*(minutes?|mins?|hours?|hrs?)\b|(\d+)\s*(分钟|分鐘|小时|小時)[后後]/i.exec(
      title,
    );
  if (relative) {
    const minutes =
      Number(relative[1] || relative[3]) *
      (/^(h|小)/i.test(relative[2] ?? relative[4] ?? "") ? 60 : 1);
    const when = new Date(now.getTime() + minutes * 60000);
    invalid =
      minutes <= 0 ||
      !Number.isFinite(when.getTime()) ||
      when.getFullYear() > 9999;
    if (!invalid) {
      day = civil(when);
      time = two(when.getHours()) + ":" + two(when.getMinutes());
      title = title.replace(relative[0], " ");
    }
  } else {
    const date =
      /(?:今天|今日|明天|明日|后天|後天|\bday after tomorrow\b|\btomorrow\b|\btoday\b)|(?:下|本|这|這)?(?:周|週|星期)[一二三四五六日天]|\b(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|(?:\d{4}[-/年])?\d{1,2}月\d{1,2}[日号號]?|\b\d{4}[-/]\d{1,2}[-/]\d{1,2}(?!\d)/i.exec(
        title,
      );
    if (date) {
      const v = date[0].toLowerCase();
      const nums = v.match(/\d+/g)?.map(Number);
      if (nums) {
        const [year = 0, month = 0, d = 0] =
          nums.length === 3 ? nums : [now.getFullYear(), ...nums];
        const value = new Date(year, month - 1, d, 12);
        if (nums.length === 2 && civil(value) < civil(now))
          value.setFullYear(year + 1);
        invalid =
          value.getMonth() !== month - 1 ||
          value.getDate() !== d ||
          year < 1000;
        if (!invalid) day = civil(value);
      } else if (/(day after|后天|後天)/.test(v)) day = shift(now, 2);
      else if (/明|tomorrow/.test(v)) day = shift(now, 1);
      else if (/今|today/.test(v)) day = civil(now);
      else {
        const weekday = /[a-z]/.test(v)
          ? [
              "monday",
              "tuesday",
              "wednesday",
              "thursday",
              "friday",
              "saturday",
              "sunday",
            ].indexOf(v.replace(/^next\s+/, ""))
          : "一二三四五六日".indexOf(v.slice(-1).replace("天", "日"));
        const delta = weekday - ((now.getDay() + 6) % 7);
        day = shift(
          now,
          /^(下|next)/.test(v)
            ? delta + 7
            : /^(本|这|這)/.test(v)
              ? delta
              : (delta + 7) % 7,
        );
      }
      if (!invalid) title = title.replace(date[0], " ");
    }
    const clock =
      /(?:\bat\s+)?(凌晨|早上|上午|中午|下午|晚上|傍晚)?\s*(\d{1,2}|[零一二两兩三四五六七八九十]{1,3})(?:[:：](\d{2})\s*(am|pm)?|[点點时時](半|一刻|三刻|\d{1,2}|[一二三四五六七八九十]{1,3})?分?|\s*(am|pm)\b)/i.exec(
        title,
      );
    if (clock?.[2]) {
      const part = (clock[1] || clock[4] || clock[6] || "").toLowerCase();
      let hour = numberCN(clock[2]);
      const fraction = clock[3] || clock[5] || "0";
      const minute =
        fraction === "半"
          ? 30
          : fraction === "一刻"
            ? 15
            : fraction === "三刻"
              ? 45
              : numberCN(fraction);
      if (
        (part && hour > 12) ||
        hour > 23 ||
        hour < 0 ||
        minute > 59 ||
        minute < 0
      )
        invalid = true;
      if (/下午|晚上|傍晚|pm/.test(part) && hour < 12) hour += 12;
      if (part === "中午" && hour < 11) hour += 12;
      if (/am|凌晨|上午/.test(part) && hour === 12) hour = 0;
      if (!invalid) {
        title = title.replace(clock[0], " ");
        time = two(hour) + ":" + two(minute);
        if (!day)
          day = shift(
            now,
            hour * 60 + minute <= now.getHours() * 60 + now.getMinutes()
              ? 1
              : 0,
          );
      }
    }
  }
  title = title
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:提醒我|remind me to\s+)/i, "")
    .trim();
  return { title, projectId, day, time, invalid };
}
