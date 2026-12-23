import { baseName } from "./food";

const rice: Record<string, string> = {
  "Rava Upma": "#f2dc9c",
  "Lemon Rice": "#f7d038",
  "Jeera Rice": "#fffdf5",
  "Millet Khichdi": "#e8bf55",
  "Schezwan Fried Rice": "#e2703a",
  "Egg Fried Rice": "#f5e1ae",
  "Veg Dum Biryani": "#f4b347",
  "Paneer Biryani": "#f4b347",
  "Hyderabadi Chicken Biryani": "#efa53a",
  "Mutton Biryani": "#efa53a",
  "Egg Biryani": "#f4b347",
};
const curry: Record<string, string> = {
  "Veg Manchurian": "#7c3117",
  "Chilli Paneer": "#b23a1c",
  "Kung Pao Chicken": "#93341a",
  "Paneer Butter Masala": "#e2762b",
  "Kadai Paneer": "#c4511f",
  "Dal Makhani": "#6b2f1e",
  "Butter Chicken": "#e0662a",
  "Rogan Josh": "#9c2417",
  "Chettinad Chicken": "#7a3a17",
  "Prawn Curry": "#e08a2b",
  "Crab Masala": "#b8431d",
};
const leaf = "#4e9b57";
const cream = "#fff8e8";
const gold = "#de9a4a";
const brown = "#7b4a2b";
const red = "#c9431e";

function disc(x: number, y: number, r: number, fill: string, rim = fill, width = 0) {
  return <circle cx={x} cy={y} r={r} fill={fill} stroke={rim} strokeWidth={width} />;
}

function cup(x: number, y: number, r: number, color: string) {
  return disc(x, y, r, color, "white", 3);
}

function bun(x: number, y: number, r: number) {
  return (
    <g>
      {disc(x, y + 2, r, "#a9622a")}
      {disc(x, y, r, gold)}
      <ellipse cx={x - r / 4} cy={y - r / 3} rx={r / 2} ry={r / 4} fill="#f3c585" />
    </g>
  );
}

// Pack a spiral into a few paths so a page of rice bowls stays small.
function scatter(colors: string[], count: number, radius: number, size: number, grain = false) {
  const paths = colors.map(() => "");
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const r = Math.sqrt(i / count) * radius;
    const x = Math.round(60 + r * Math.cos(a)),
      y = Math.round(60 + r * Math.sin(a));
    const dx = grain ? Math.round(6 * Math.cos(i)) : 0,
      dy = grain ? Math.round(6 * Math.sin(i)) : 0;
    paths[i % colors.length] += `M${x} ${y}l${dx} ${dy}`;
  }
  return paths.map((d, i) => (
    <path key={d} d={d} stroke={colors[i]} strokeWidth={size} strokeLinecap="round" />
  ));
}

function topping(name: string) {
  if (name.includes("Paneer"))
    return [
      [44, 48],
      [68, 42],
      [78, 64],
      [54, 70],
      [66, 82],
      [38, 68],
    ].map(([x = 0, y = 0]) => (
      <rect
        key={x}
        x={x - 8}
        y={y - 8}
        width="16"
        height="15"
        rx="3"
        fill={name.includes("Salad") ? gold : cream}
        stroke="#deb377"
        transform={`rotate(${x - 60} ${x} ${y})`}
      />
    ));
  if (name === "Egg Biryani")
    return (
      <>
        {cup(46, 52, 7, "#f6b21b")}
        {cup(72, 50, 7, "#f6b21b")}
        {cup(60, 74, 7, "#f6b21b")}
      </>
    );
  if (name === "Prawn Curry")
    return [0, 90, 180, 270].map((a) => (
      <path
        key={a}
        transform={`rotate(${a} 60 60)`}
        d="M37 53a10 10 0 1 1 17 0"
        stroke="#f99d75"
        strokeWidth="7"
        fill="none"
      />
    ));
  if (name === "Crab Masala")
    return (
      <g fill="#e0502a">
        <path d="M32 34L60 60 88 34M26 58H94M28 76L60 60 92 76" stroke="#e0502a" strokeWidth="5" />
        <ellipse cx="60" cy="60" rx="21" ry="16" />
        {disc(53, 48, 2, brown)}
        {disc(67, 48, 2, brown)}
      </g>
    );
  if (name === "Dal Makhani") return scatter(["#8e4a31"], 40, 34, 4);
  if (name === "Veg Manchurian") return scatter(["#a24b24", "#5a200e"], 9, 26, 16);
  if (/Chicken|Mutton|Rogan/.test(name))
    return [10, 90, 170, 250].map((a) => (
      <g key={a} transform={`rotate(${a} 60 60)`}>
        <ellipse
          cx="46"
          cy="47"
          rx="13"
          ry="9"
          fill={name.includes("Chicken") ? "#a34a1d" : "#6e2f18"}
        />
        <ellipse cx="44" cy="45" rx="8" ry="4" fill="#d98146" />
      </g>
    ));
  if (name.includes("Veg") || name.includes("Fried"))
    return scatter([leaf, name.startsWith("Egg") ? "#ffc02e" : red], 14, 31, 6, true);
  if (name === "Jeera Rice" || name === "Lemon Rice") return scatter([brown], 16, 30, 3, true);
  return null;
}

function meal(name: string) {
  const grains = rice[name],
    sauce = curry[name];
  const herbs = scatter(["#3e9a4c"], 9, 29, 4, true);
  if (grains || sauce)
    return (
      <>
        {disc(60, 60, 44, grains ?? sauce ?? gold, grains ? brown : "#3b3340", 8)}
        {grains ? (
          scatter([cream, gold, grains], 115, 35, 2.5, true)
        ) : (
          <path d="M34 52Q55 25 82 42" fill="none" stroke="#fff" opacity=".3" strokeWidth="5" />
        )}
        {topping(name)}
        {herbs}
        {/Butter|Makhani/.test(name) && (
          <path d="M44 62q15-14 30 0" stroke={cream} strokeWidth="3" fill="none" />
        )}
      </>
    );
  if (/Dosa|Idli|Medu/.test(name)) {
    const vada = name === "Medu Vada";
    return (
      <>
        <ellipse cx="60" cy="60" rx="55" ry="40" fill={leaf} />
        <path stroke="#8cc58f" strokeWidth="2" d="M8 60H112" />
        {name.endsWith("Dosa") ? (
          <>
            <g transform="rotate(-16 60 60)">
              <rect
                x="12"
                y="38"
                width="92"
                height="26"
                rx="12"
                fill={name.startsWith("Mysore") ? "#d2692f" : "#de9836"}
                stroke="#b8701c"
                strokeWidth="2"
              />
              <path d="M22 45H92" stroke="#f6cd83" strokeWidth="3" />
              <path d="M28 54h62" stroke={brown} strokeWidth="4" strokeDasharray="4 11" />
            </g>
            {cup(48, 82, 10, cream)}
            {cup(76, 80, 10, red)}
          </>
        ) : (
          <>
            {[0, 120, 240].map((a) => (
              <g key={a} transform={`rotate(${a} 53 56)`}>
                {disc(53, 70, 12, vada ? gold : cream, vada ? brown : "#d9d2c4", 1.5)}
                {vada && disc(53, 70, 4, leaf)}
              </g>
            ))}
            {cup(89, 63, 12, vada ? cream : "#d3742b")}
          </>
        )}
      </>
    );
  }
  switch (name) {
    case "Veg Hakka Noodles":
      return (
        <>
          {disc(60, 60, 44, "#e9b95c", "#b3261e", 8)}
          {Array.from({ length: 15 }, (_, i) => i).map((i) => (
            <path
              key={i * 4}
              d={`M32 ${30 + i * 4}q14 ${Math.sin(i) * 12} 28 0t28 0`}
              stroke={i % 2 ? "#f8da94" : "#d79b38"}
              fill="none"
              strokeWidth="3"
            />
          ))}
          {scatter([red, leaf], 10, 28, 4, true)}
        </>
      );
    case "Veg Thali":
      return (
        <>
          {disc(60, 60, 50, "#e4e7ed", "#c9ced8", 5)}
          {[gold, "#d3742b", "#6b2f1e", leaf, cream].map((c, i) => (
            <g key={c} transform={`rotate(${i * 51 - 95} 60 60)`}>
              {disc(60, 30, 11, c, "#aeb4c0", 2)}
            </g>
          ))}
          {bun(56, 76, 18)}
        </>
      );
    case "Quinoa Salad":
    case "Paneer Tikka Salad":
    case "Grilled Chicken Bowl":
      return (
        <>
          {disc(60, 60, 44, name.startsWith("Quinoa") ? "#f1e0b8" : leaf, "#f4f0f7", 8)}
          {scatter([leaf, "#a9d07a", "#7fb85a"], 27, 32, 11, true)}
          {scatter([red], 8, 28, 10)}
          {name.startsWith("Grilled") ? (
            <path d="M38 47h44M38 60h44M38 73h44" stroke="#c47a36" strokeWidth="9" />
          ) : (
            topping(name)
          )}
        </>
      );
    case "Gulab Jamun":
    case "Rasmalai":
    case "Fruit Custard": {
      const jamun = name === "Gulab Jamun";
      return (
        <>
          {disc(60, 60, 44, jamun ? "#e9a13b" : "#fbe7a9", "#f4f0f7", 8)}
          {name === "Fruit Custard"
            ? scatter([red, "#7c3f98", leaf, gold], 18, 30, 10)
            : [0, 120, 240].map((a) => (
                <g key={a} transform={`rotate(${a} 60 58)`}>
                  {disc(60, 73, 12, jamun ? "#93401f" : cream, jamun ? "#6b2812" : "#ebcb6a", 2)}
                  {disc(56, 68, 3, jamun ? gold : "white")}
                </g>
              ))}
          {name === "Rasmalai" && herbs}
        </>
      );
    }
  }
  const butter = <rect x="54" y="68" width="14" height="11" rx="3" fill="#fff0a6" />;
  switch (name) {
    case "Fish Fry":
      return (
        <>
          <g transform="rotate(-20 60 60)">
            <path d="M24 60Q50 30 84 58L98 46V76L84 64Q50 90 24 60" fill="#c46a22" />
            {disc(36, 57, 3, brown)}
            <path d="M50 54v13M60 54v13M70 54v13" stroke="#8e4512" strokeWidth="3" />
          </g>
          {cup(84, 88, 8, "#f9d94a")}
        </>
      );
    case "Chole Bhature":
      return (
        <>
          {bun(46, 46, 23)}
          {cup(76, 76, 17, brown)}
          {disc(72, 72, 4, gold)}
          {disc(82, 78, 4, gold)}
          {disc(73, 83, 4, gold)}
        </>
      );
    case "Aloo Paratha":
      return (
        <>
          {bun(60, 57, 33)}
          {scatter([brown], 15, 26, 5)}
          {butter}
        </>
      );
    case "Pav Bhaji":
      return (
        <>
          {bun(42, 40, 16)}
          {bun(74, 38, 16)}
          {cup(60, 77, 20, red)}
          {butter}
        </>
      );
    case "Vada Pav":
      return (
        <>
          {bun(60, 58, 30)}
          <path d="M32 66Q60 80 88 66" stroke="#f6d26b" strokeWidth="9" fill="none" />
          <path d="M34 72Q60 86 86 72" stroke={leaf} strokeWidth="4" fill="none" />
        </>
      );
    case "Dabeli":
      return (
        <>
          {bun(44, 52, 21)}
          {bun(78, 66, 21)}
          {scatter([red, cream], 22, 14, 5)}
        </>
      );
    case "Chicken Kathi Roll":
      return (
        <g transform="rotate(-28 60 60)">
          {[44, 64].map((y) => (
            <g key={y}>
              <rect x="22" y={y} width="76" height="13" rx="6" fill="#e3b06a" />
              {disc(24, y + 6, 6, brown)}
              <rect x="76" y={y} width="24" height="13" rx="6" fill="white" />
            </g>
          ))}
        </g>
      );
    case "Pani Puri":
      return (
        <>
          {[0, 60, 120, 180, 240].map((a) => (
            <g key={a} transform={`rotate(${a} 57 56)`}>
              {disc(57, 34, 10, gold)}
              {disc(57, 34, 4, brown)}
            </g>
          ))}
          {cup(76, 80, 13, leaf)}
        </>
      );
    case "Bhel Puri":
    case "Sprouts Chaat":
      return (
        <>
          {scatter([name.startsWith("Bhel") ? gold : leaf, cream, "#e8b24e"], 90, 32, 8)}
          {scatter([red], 12, 26, 6)}
          {herbs}
        </>
      );
    case "Chocolate Brownie":
      return (
        <g transform="rotate(-14 60 60)">
          <rect x="34" y="36" width="52" height="46" rx="6" fill="#5e2f1c" />
          <path
            d="M40 48q8-6 14 0t14 0 12 0M40 64q8-6 14 0t14 0 12 0"
            stroke="#8d5236"
            strokeWidth="3"
            fill="none"
          />
        </g>
      );
    case "Peanut Chikki":
      return (
        <>
          <path d="M34 47h24m4 0h24M34 74h24m4 0h24" stroke="#d08e38" strokeWidth="24" />
          {scatter([cream], 26, 26, 5)}
        </>
      );
    default:
      return null;
  }
}

export function DishArt({ name }: { name: string }) {
  const base = baseName(name);
  const onLeaf = /Dosa|Idli|Medu/.test(base);
  return (
    <svg aria-hidden="true" className="art" viewBox="0 0 120 120">
      <ellipse
        cx="60"
        cy="63"
        rx={onLeaf ? 55 : 49}
        ry={onLeaf ? 40 : 49}
        fill="#2a1435"
        opacity=".1"
      />
      {!onLeaf && disc(60, 60, 44, "#f4f0f7", "white", 10)}
      {meal(base)}
    </svg>
  );
}
