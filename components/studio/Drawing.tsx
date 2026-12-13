import {
  gap,
  lengthOf,
  sizes,
  type House,
  type Item,
  type Wall,
} from "./model";

function Dimension({ from, to, y }: { from: number; to: number; y: number }) {
  const length = to - from;
  return (
    <g stroke="#526372" strokeWidth=".012" fill="none">
      <path d={`M${from} ${y}H${to}`} />
      {[from, to].map((x, i) => (
        <path
          key={i}
          d={`M${x} -.16V${y - 0.09} M${x - 0.07} ${y + 0.07}l.14 -.14`}
        />
      ))}
      {length > 0.45 && (
        <text
          x={(from + to) / 2}
          y={y - 0.063}
          textAnchor="middle"
          fontSize=".165"
          fontWeight="500"
          stroke="none"
        >
          {Math.round(length * 1000)}
        </text>
      )}
    </g>
  );
}
export function Dimensions({ edge }: { edge: Wall }) {
  const l = lengthOf(edge),
    r = gap(edge, true) / 2,
    t = l * edge.at;
  const points = r ? [0, t - r, t + r, l] : [0, l];
  return (
    <g
      transform={`translate(${edge.x} ${edge.z}) rotate(${(Math.atan2(edge.v - edge.z, edge.u - edge.x) * 180) / Math.PI})`}
    >
      <Dimension from={0} to={l} y={-0.88} />
      {r > 0 &&
        points
          .slice(1)
          .map((v, i) => (
            <Dimension key={i} from={points[i]} to={v} y={-0.45} />
          ))}
    </g>
  );
}
export function Linework({ edge, outer }: { edge: Wall; outer: boolean }) {
  const length = lengthOf(edge),
    size = gap(edge, outer),
    x = edge.at * length - size / 2;
  const thickness = outer ? 0.2 : 0.135;
  return (
    <g
      transform={`translate(${edge.x} ${edge.z}) rotate(${(Math.atan2(edge.v - edge.z, edge.u - edge.x) * 180) / Math.PI})`}
    >
      <path
        d={`M0 0H${length}`}
        stroke="#203041"
        strokeWidth={thickness}
        strokeLinecap="square"
      />
      {size > 0 && (
        <g
          transform={`translate(${x} 0)`}
          fill="none"
          stroke="#233d52"
          strokeWidth=".018"
        >
          <rect
            x={0}
            y={-thickness / 2 - 0.012}
            width={size}
            height={thickness + 0.024}
            fill="white"
            stroke="none"
          />
          {edge.opening === "door" ? (
            <>
              <path
                d={`M0 ${size} A${size} ${size} 0 0 0 ${size} 0`}
                stroke="#62778a"
                strokeDasharray=".055 .033"
              />
              <rect width=".046" height={size} fill="#dde4e9" />
              <path d={`M0 -.11v.22 M${size} -.11v.22`} strokeWidth=".05" />
            </>
          ) : (
            <>
              <rect width={size} height=".115" y="-.0575" fill="#d4e8f3" />
              <path
                d={`M0 0h${size} M${size / 2} -.065v.13 M0 -.1v.2 M${size} -.1v.2`}
              />
            </>
          )}
        </g>
      )}
    </g>
  );
}
export function Symbol2D({ item, label }: { item: Item; label: string }) {
  const [w, d] = sizes[item.kind],
    x = -w / 2,
    y = -d / 2;
  const box = <rect x={x} y={y} width={w} height={d} rx=".025" />;
  const drawing = {
    coffee: (
      <>
        <rect x={x} y={y} width={w} height={d} rx=".28" />
        <circle cx="-.22" r=".09" />
        <rect x=".08" y="-.09" width=".25" height=".18" />
      </>
    ),
    rug: (
      <rect
        x={x}
        y={y}
        width={w}
        height={d}
        strokeDasharray=".055 .03"
        fill="#c6bca5"
        fillOpacity=".16"
      />
    ),
    sofa: (
      <>
        <rect x="-1" y="-.45" width="2" height=".9" rx=".09" />
        {[-0.85, 0.01].map((a) => (
          <g key={a}>
            <rect x={a} y="-.26" width=".84" height=".71" rx=".075" />
            <rect x={a} y="-.435" width=".84" height=".22" rx=".06" />
          </g>
        ))}
      </>
    ),
    bed: (
      <>
        {box}
        <path
          d="M-.8 -.44H.8V.99H-.8Z M-.8 -.31H.8 M-.8 .56H.8 M-.8 .81H.8"
          fill="#e1e6e9"
        />
        {[-0.74, 0.025].map((a) => (
          <rect key={a} x={a} y="-.96" width=".71" height=".43" rx=".07" />
        ))}
      </>
    ),
    chair: (
      <>
        <rect x={x} y={y} width={w} height={d} rx=".12" />
        <path d="M-.28 -.13Q0 -.26 .28 -.13" />
      </>
    ),
    table: (
      <>
        <rect x={x} y={y} width={w} height={d} rx=".08" />
        <circle cx="-.24" cy=".03" r=".11" />
        <path d="M.12 -.1h.28v.2H.12z" transform="rotate(12)" />
      </>
    ),
    kitchen: (
      <>
        {box}
        <rect x="-.99" y="-.22" width=".62" height=".44" rx=".05" />
        <circle cx="-.69" cy=".02" r=".04" />
        {[0.48, 0.76].map((a) =>
          [-0.13, 0.13].map((b) => (
            <circle key={a + b} cx={a} cy={b} r=".099" />
          )),
        )}
      </>
    ),
    desk: (
      <>
        {box}
        <path d="M-.29 -.18h.58v.07h-.58z M-.23 0h.46v.14h-.46z" />
      </>
    ),
    plant: (
      <>
        {Array.from({ length: 9 }, (_, i) => (
          <ellipse
            key={i}
            rx=".069"
            ry=".166"
            cy=".15"
            transform={`rotate(${i * 40})`}
            fill="#dce8df"
          />
        ))}
      </>
    ),
    lamp: (
      <>
        <circle r=".235" />
        <circle r=".055" />
        <path d="M-.16 -.16L.16 .16 M-.16 .16L.16 -.16" />
      </>
    ),
    shelf: (
      <>
        {box}
        <path d="M-.2 -.22V.22 M.2 -.22V.22" />
      </>
    ),
    wardrobe: (
      <>
        {box}
        <path
          d="M-.8 -.31L.8 .31 M-.8 .31L.8 -.31"
          strokeDasharray=".05 .035"
        />
      </>
    ),
  };
  return (
    <g
      transform={`translate(${item.x} ${item.z}) rotate(${item.turn * 90})`}
      stroke="#657682"
      strokeWidth=".016"
      fill="#f3f5f6"
    >
      <title>{label}</title>
      {drawing[item.kind]}
    </g>
  );
}
export function Sheet({ house: h }: { house: House }) {
  const a = h.width / 2,
    b = h.depth / 2;
  return (
    <>
      <defs>
        <pattern
          id="grid25"
          width=".25"
          height=".25"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M.25 0H0V.25"
            stroke="#dce4e8"
            strokeWidth=".009"
            fill="none"
          />
        </pattern>
        <pattern id="major" width="1" height="1" patternUnits="userSpaceOnUse">
          <rect width="1" height="1" fill="url(#grid25)" />
          <path d="M1 0H0V1" stroke="#b3c5ce" strokeWidth=".012" fill="none" />
        </pattern>
      </defs>
      <rect x={-a} y={-b} width={h.width} height={h.depth} fill="url(#major)" />
      <g transform={`translate(${-a} ${b + 0.5})`} fontSize=".165">
        <rect width="2" height=".075" fill="#24394d" />
        <path d="M.5 .037H1 M1.5 .037H2" stroke="white" strokeWidth=".052" />
        <text y=".28">0</text>
        <text x="1" y=".28">
          1
        </text>
        <text x="2" y=".28">
          2 m
        </text>
        <text
          x={h.width}
          y=".1"
          textAnchor="end"
          fontSize=".22"
          fontWeight="600"
        >
          {h.width * h.depth} m²
        </text>
      </g>
    </>
  );
}
