import { useCallback, useMemo } from "react";
import { Globe2 } from "lucide-react";

import { t, useLocale } from "@/locales/strings";
import { Choice, type Option } from "@/ui/choice";

import { zone, cityNames } from "./timeZones";

const zones = Array.from(
  new Set([
    zone,
    "UTC",
    "Asia/Shanghai",
    "Pacific/Honolulu",
    ...Intl.supportedValuesOf("timeZone"),
  ]),
);

export function ZonePicker({
  value,
  at,
  onChange,
}: {
  value: string;
  at: number;
  onChange: (z: string) => void;
}) {
  const locale = useLocale();
  const options = useMemo(
    () =>
      Array.from(new Set([...zones, value])).map((z) => ({
        value: z,
        label: cityNames[z]
          ? t(cityNames[z])
          : z.slice(z.lastIndexOf("/") + 1).replaceAll("_", " "),
        keywords:
          z === "Asia/Shanghai"
            ? t("zoneBeijing")
            : z === "Pacific/Honolulu"
              ? t("zoneHawaii")
              : "",
      })),
    [locale, value],
  );
  // Evaluate offsets at the actual next instant, including a DST change on the same day.
  const describe = useCallback(
    (option: Option) => {
      const offset =
        new Intl.DateTimeFormat("en", {
          timeZone: option.value,
          timeZoneName: "longOffset",
        })
          .formatToParts(at * 1000)
          .find((f) => f.type === "timeZoneName")
          ?.value.replace("GMT", "UTC") ?? "";
      const short = offset.replace(/([+-])0/, "$1").replace(/:00$/, "");
      return {
        ...option,
        detail: offset,
        keywords: [
          option.keywords,
          short,
          offset.replace("UTC", "GMT"),
          short.replace("UTC", "GMT"),
        ].join(" "),
      };
    },
    [at],
  );
  return (
    <Choice
      name="timezone"
      property
      options={options}
      describe={describe}
      value={value}
      search="findZone"
      icon={<Globe2 />}
      onChange={onChange}
    />
  );
}
