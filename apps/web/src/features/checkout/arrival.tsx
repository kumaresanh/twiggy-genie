import { Bike, CookingPot } from "lucide-react";

/** The time in its two parts, so people see why it takes this long. */
export function Arrival({ eta, travel }: { eta: number; travel: number }) {
  const parts = [
    { label: "cooking", minutes: eta - travel, Icon: CookingPot },
    { label: "on the way", minutes: travel, Icon: Bike },
  ];
  return (
    <div className="arrival">
      <p>
        Arrives in about <b>{eta} minutes</b>
      </p>
      <ul>
        {parts.map(({ label, minutes, Icon }) => (
          <li key={label} style={{ flexGrow: minutes }}>
            <Icon />
            {minutes} min {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
