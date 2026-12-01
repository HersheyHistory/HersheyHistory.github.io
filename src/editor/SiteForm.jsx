// Everything about one site, with the labels the Historical Society already
// knows from the plain-text site sheet.
import { useState } from "react";
import MapPicker from "./MapPicker.jsx";
import PhotoField from "./PhotoField.jsx";
import {
  Button,
  Notice,
  NumberField,
  Section,
  TextField,
  parseNumber,
  parseYear,
} from "./ui.jsx";
import { googleMapUrlFor, isAutoMapUrl, siteProblems } from "../siteRules.js";

export default function SiteForm({ site, number, onChange, photoUrl, onUploadPhoto, imageExists, onBack }) {
  const [showScoring, setShowScoring] = useState(site.pointsPerMile != null);
  const name = site.shortTitle || site.title || "the new site";
  const set = (field) => (value) => onChange({ [field]: value }, `change ${name}`);
  const problems = siteProblems(site, imageExists);

  const photo = (imageField, focusField, label, help) => (
    <PhotoField
      label={label}
      help={help}
      path={site[imageField]}
      focus={site[focusField]}
      photoUrl={photoUrl}
      onUpload={async (file) => {
        const which = imageField === "thenImage" ? "then" : "now";
        const { path, focus } = await onUploadPhoto(file, `${site.shortTitle || site.title || "site"} ${which}`);
        onChange({ [imageField]: path, [focusField]: focus }, `new ${which} photo for ${name}`);
      }}
      onRemove={() =>
        onChange({ [imageField]: null, [focusField]: null }, `take the ${imageField === "thenImage" ? "old" : "present-day"} photo off ${name}`)
      }
      onFocusChange={(focus) => onChange({ [focusField]: focus }, `mark the circle on ${name}`)}
    />
  );

  const links = site.archiveLinks || [];
  const setLinks = (next) => onChange({ archiveLinks: next }, `change the archive links for ${name}`);

  return (
    <div className="grid gap-5">
      <div>
        <Button kind="quiet" onClick={onBack} className="-ml-3">
          ← All sites
        </Button>
        <h2 className="mt-1 text-[28px] md:text-[34px] font-black leading-tight">
          Site {number}: {site.title || "New site"}
        </h2>
      </div>

      {problems.length ? (
        <Notice tone="warn">
          <b>Not finished yet, so it stays out of the game.</b>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Notice>
      ) : (
        <Notice tone="good">
          <b>Ready to play.</b> Your changes are saved as you type.
        </Notice>
      )}

      <Section title="Name">
        <TextField label="Title" help="Full name, shown on the answer page." value={site.title} onChange={set("title")} />
        <TextField
          label="Short title"
          help="Short name for the final score screen."
          value={site.shortTitle}
          onChange={set("shortTitle")}
        />
      </Section>

      <Section title="Old photo" help="The historic photo players study before they guess.">
        {photo("thenImage", "thenFocus", "Photo")}
        <NumberField
          label="Photo year"
          help="Four-digit year the OLD photo was taken. Players are scored against this. Leave blank if unknown, and every guess scores full marks for the year."
          value={site.photoYear}
          onChange={set("photoYear")}
          parse={parseYear}
          problem="Use a four-digit year, like 1929."
        />
        <TextField
          label="Date as the archive writes it (optional)"
          help='For an approximate date, write it like "Circa 1925". A guess in the right decade then scores full marks.'
          value={site.yearScoring}
          onChange={set("yearScoring")}
        />
        <TextField
          label="Caption"
          help="Shown under the old photo on the answer page."
          value={site.historicLabel}
          onChange={set("historicLabel")}
        />
      </Section>

      <Section title="Present-day photo" help="Shown beside the old photo after players guess. Optional.">
        {photo("nowImage", "nowFocus", "Photo")}
        <NumberField
          label="Year taken"
          value={site.nowYear}
          onChange={set("nowYear")}
          parse={parseYear}
          problem="Use a four-digit year, like 2026."
        />
        <TextField
          label="Caption"
          help="Shown under the present-day photo."
          value={site.modernLabel}
          onChange={set("modernLabel")}
        />
      </Section>

      <Section title="Location" help="Click the map where the site is, or drag the pin. Players are scored by how close they get.">
        <MapPicker
          lat={site.lat}
          lng={site.lng}
          onPick={(lat, lng) =>
            onChange(
              {
                lat,
                lng,
                ...(isAutoMapUrl(site.googleMapUrl) ? { googleMapUrl: googleMapUrlFor(lat, lng) } : {}),
              },
              `move ${name} on the map`,
            )
          }
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Latitude"
            value={site.lat}
            onChange={set("lat")}
            parse={parseNumber}
            problem="Use a number, like 40.2997."
          />
          <NumberField
            label="Longitude"
            value={site.lng}
            onChange={set("lng")}
            parse={parseNumber}
            problem="Use a number, like -76.6597."
          />
        </div>
        <TextField
          label="Google Maps link"
          help="Filled in for you when you click the map. Paste a different link to use that instead."
          value={site.googleMapUrl}
          onChange={set("googleMapUrl")}
        />
      </Section>

      <Section title="Hints" help="Shown to players BEFORE they guess. Put each hint on its own line. Don't give away the name of the place.">
        <TextField label="Hints" value={site.hint} onChange={set("hint")} multiline rows={6} />
      </Section>

      <Section title="The story" help="Shown on the answer page.">
        <TextField label="History" value={site.history} onChange={set("history")} multiline rows={6} />
        <TextField
          label="Full history (optional)"
          help='A longer version behind the "Read full story" button.'
          value={site.fullHistory}
          onChange={set("fullHistory")}
          multiline
          rows={8}
        />
      </Section>

      <Section title="Archive links" help='Shown under "More historical images". Usually a PastPerfect search.'>
        {links.map((link, i) => (
          <div key={i} className="grid gap-3 rounded-xl bg-[#fff8e7] p-4">
            <TextField
              label="Link text"
              value={link.label}
              onChange={(v) => setLinks(links.map((l, j) => (j === i ? { ...l, label: v } : l)))}
            />
            <TextField
              label="Web address"
              placeholder="https://"
              value={link.url}
              onChange={(v) => setLinks(links.map((l, j) => (j === i ? { ...l, url: v.trim() } : l)))}
            />
            {link.url && !/^https?:\/\/\S+$/i.test(link.url) && (
              <p className="text-[14px] font-bold text-[#8a1c1c]">
                The address must start with https:// and this link is left out until it does.
              </p>
            )}
            <div>
              <Button kind="quiet" onClick={() => setLinks(links.filter((_, j) => j !== i))}>
                Remove this link
              </Button>
            </div>
          </div>
        ))}
        <div>
          <Button
            onClick={() =>
              setLinks([...links, { label: "Search the Historical Society archive", url: "" }])
            }
          >
            Add a link
          </Button>
        </div>
      </Section>

      <Section title="Scoring">
        {showScoring ? (
          <NumberField
            label="Points lost per mile (optional)"
            help="Only for a far-away place, such as Hershey, Cuba. Leave blank for the usual rule: 100 points lost for every tenth of a mile."
            value={site.pointsPerMile}
            onChange={set("pointsPerMile")}
            parse={parseNumber}
            problem="Use a number, like 1."
          />
        ) : (
          <p className="text-[15px]">
            This site uses the usual scoring.{" "}
            <Button kind="quiet" onClick={() => setShowScoring(true)}>
              Change it for a far-away place
            </Button>
          </p>
        )}
      </Section>

      <div>
        <Button kind="primary" onClick={onBack}>
          Done, back to all sites
        </Button>
      </div>
    </div>
  );
}
