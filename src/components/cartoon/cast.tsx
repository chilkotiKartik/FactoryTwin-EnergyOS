import { Blob, C, Fist, Glove, Limb, Line, Shape, Sweat } from "./ink";

export type FurnaceMood = "melt" | "hold" | "empty" | "pour";

const FLAMES = "M78 98 C70 70 84 54 92 30 C104 44 104 58 112 66 C116 40 130 26 136 2 C154 22 152 44 160 58 C168 42 176 34 180 16 C196 36 192 56 200 68 C208 60 212 50 214 38 C232 58 246 76 240 98 Z";
const FLAMES_IN = "M108 98 C104 82 116 74 120 62 C130 72 132 80 140 82 C142 66 150 58 156 44 C166 60 166 72 172 82 C180 78 184 70 188 62 C202 76 212 84 208 98 Z";

/** The furnace. Stands on y = 372, about 320 wide. */
export function Furnace({ mood }: { mood: FurnaceMood }) {
  const awake = mood !== "empty";
  return (
    <g>
      <Limb d="M122 306 L118 350" fill={C.teal} w={24} />
      <Limb d="M202 306 L208 350" fill={C.teal} w={24} />
      <Shape fill={C.ink} d="M104 346 L136 346 L138 370 L78 370 C76 354 90 350 104 346 Z" />
      <Shape fill={C.ink} d="M192 346 L224 346 C240 350 252 356 250 370 L190 370 Z" />
      {mood === "hold" ? <Limb d="M74 176 C24 190 20 246 78 252" fill={C.steelDark} w={20} /> : null}
      {mood === "melt" ? <Limb d="M72 190 C30 196 10 170 26 130" fill={C.steelDark} w={20} /> : null}
      {mood === "empty" ? <Limb d="M72 190 C46 220 42 250 52 282" fill={C.steelDark} w={20} /> : null}
      {mood === "pour" ? <Limb d="M72 190 C40 206 28 234 40 262" fill={C.steelDark} w={20} /> : null}

      {mood === "melt" || mood === "pour" ? (
        <>
          <Shape fill={C.orange} d={FLAMES} />
          <Blob fill={C.yellow} d={FLAMES_IN} />
        </>
      ) : null}
      {mood === "hold" ? (
        <>
          <Shape fill={C.yellow} d="M76 98 C82 78 104 84 112 80 C120 62 148 66 152 78 C166 68 190 70 196 82 C214 74 238 82 240 98 Z" />
          <Line d="M112 52 C102 42 122 34 112 22 M162 46 C150 34 174 26 162 10 M210 54 C200 44 220 36 210 24" w={5} />
        </>
      ) : null}

      <Shape fill={C.steel} w={6} d="M64 116 C56 180 64 262 92 306 C120 326 202 326 230 306 C258 262 264 180 256 116 Z" />
      <Blob fill={C.steelDark} d="M250 128 C252 190 244 258 222 300 C214 306 202 310 192 311 C222 270 232 190 228 128 Z" />
      {/* The copper coil that heats the charge. */}
      <Line d="M77 268 C116 284 206 284 245 268" w={15} />
      <Line d="M78 267 C116 282 206 282 243 267" w={8} color={C.orange} />
      <Line d="M88 292 C122 306 200 306 235 292" w={15} />
      <Line d="M89 291 C122 304 200 304 233 291" w={8} color={C.orange} />
      <Shape fill={C.teal} w={6} d="M48 98 C50 86 90 92 160 92 C226 92 262 90 270 92 L298 80 C308 86 298 112 274 124 C262 130 62 130 50 122 C42 116 44 104 48 98 Z" />
      <Line d="M70 107 C120 112 200 112 252 106" w={4} color={C.steelDark} />

      <FurnaceFace mood={mood} />

      {mood === "hold" ? (
        <>
          <Fist x={84} y={252} r={10} />
          <Limb d="M248 178 C300 190 298 240 268 250" fill={C.steelDark} w={20} />
          <Fist x={250} y={252} r={-10} flip />
          <Sweat x={282} y={148} s={1.2} r={-20} />
          <Sweat x={36} y={140} s={1} r={20} />
          <Sweat x={302} y={182} s={0.8} r={-30} />
        </>
      ) : null}
      {mood === "melt" ? (
        <>
          <Glove x={26} y={118} r={-86} />
          <Limb d="M250 190 C292 196 312 168 296 128" fill={C.steelDark} w={20} />
          <Glove x={296} y={116} r={86} flip />
        </>
      ) : null}
      {mood === "empty" ? (
        <>
          <Glove x={54} y={292} r={80} />
          <Limb d="M250 190 C276 220 280 250 270 282" fill={C.steelDark} w={20} />
          <Glove x={268} y={292} r={-80} flip />
          <Line d="M250 52 L272 52 L252 74 L276 74 M286 14 L316 14 L288 44 L320 44" w={7} />
        </>
      ) : null}
      {mood === "pour" ? (
        <>
          <Glove x={42} y={272} r={70} />
          <Limb d="M250 190 C284 190 300 176 306 158" fill={C.steelDark} w={20} />
          <Glove x={308} y={148} r={70} flip />
        </>
      ) : null}
      {awake ? null : <Line d="M92 78 C96 70 108 72 110 64" w={4} color={C.steelDark} />}
    </g>
  );
}

function FurnaceFace({ mood }: { mood: FurnaceMood }) {
  if (mood === "empty")
    return (
      <g>
        <Line d="M104 188 C114 202 140 202 150 188 M172 188 C182 202 206 202 216 188" w={6.5} />
        <Shape fill={C.rust} w={4.5} d="M150 232 C152 220 172 220 174 232 C174 246 152 246 150 232 Z" />
      </g>
    );
  const hold = mood === "hold";
  return (
    <g>
      <Shape fill={C.paper} d="M104 186 C104 142 154 140 156 184 C158 226 106 228 104 186 Z" />
      <Shape fill={C.paper} d="M164 184 C164 142 212 142 214 184 C216 226 166 226 164 184 Z" />
      {hold ? (
        <>
          {/* Half-shut eyes, looking away at the clock. */}
          <Blob d="M136 172 C136 194 154 196 155 180 L154 170 Z" />
          <Blob d="M192 172 C192 194 212 196 212 180 L211 170 Z" />
          <Shape fill={C.steelDark} w={4.5} d="M102 178 C104 138 154 138 157 172 Z" />
          <Shape fill={C.steelDark} w={4.5} d="M162 174 C166 138 212 140 216 174 Z" />
          <Line d="M128 240 C140 228 150 244 162 236 C174 228 184 242 196 234" w={6.5} />
        </>
      ) : (
        <>
          <ellipse cx={138} cy={190} rx={11} ry={17} fill={C.ink} />
          <ellipse cx={184} cy={189} rx={11} ry={17} fill={C.ink} />
          <circle cx={142} cy={182} r={4.5} fill={C.paper} />
          <circle cx={188} cy={181} r={4.5} fill={C.paper} />
          <Line d="M98 146 C110 130 130 128 142 136 M176 134 C190 126 208 132 218 146" w={7.5} />
          <Shape fill={C.rust} d="M112 226 C140 240 184 240 210 224 C208 256 184 266 162 265 C136 264 116 252 112 226 Z" />
          <Blob fill={C.paper} d="M118 227 C142 239 182 239 204 226 C203 234 200 239 196 242 C176 248 142 248 124 241 C120 237 119 232 118 227 Z" />
        </>
      )}
    </g>
  );
}

/** The late mould: a box of rammed sand, always running. Stands on y = 230, about 230 wide. */
export function Mould({ calm = false }: { calm?: boolean }) {
  return (
    <g>
      {calm ? (
        <>
          <Limb d="M82 176 L80 208" fill={C.sand} w={16} />
          <Limb d="M146 176 L148 208" fill={C.sand} w={16} />
          <Shape fill={C.ink} d="M68 206 L94 206 L94 226 L46 226 C48 212 56 210 68 206 Z" />
          <Shape fill={C.ink} d="M136 206 L160 206 C176 210 184 214 184 226 L134 226 Z" />
        </>
      ) : (
        <>
          <Limb d="M80 174 C70 196 40 194 26 208" fill={C.sand} w={16} />
          <Limb d="M150 174 C164 190 186 186 196 204" fill={C.sand} w={16} />
          <Shape fill={C.ink} d="M34 200 L20 224 L6 218 C-2 204 6 188 14 186 Z" />
          <Shape fill={C.ink} d="M186 198 L206 192 C222 194 230 202 226 212 L190 222 Z" />
        </>
      )}
      <Limb d={calm ? "M44 118 C22 132 18 150 28 164" : "M46 116 C20 110 6 122 2 140"} fill={C.sand} w={16} />
      <Shape fill={C.sand} w={6} d="M44 40 L186 34 L190 104 L42 108 Z" />
      <Shape fill={C.blue} w={6} d="M36 104 L198 100 L194 176 L42 178 Z" />
      <Line d="M36 105 L198 101" w={6} />
      <Shape fill={C.ink} w={3} d="M98 36 C98 18 134 16 136 34 C128 40 106 41 98 36 Z" />
      <Line d="M58 54 L62 55 M76 48 L79 50 M168 50 L172 52 M56 92 L60 93 M176 88 L179 90 M152 44 L155 45" w={5} />
      <Blob fill="#3f7c95" d="M170 104 L194 104 L191 174 L166 174 Z" />
      <Shape fill={C.paper} w={4.5} d="M84 74 C84 50 114 50 115 74 C116 98 84 98 84 74 Z" />
      <Shape fill={C.paper} w={4.5} d="M122 73 C122 50 150 50 151 73 C152 97 122 97 122 73 Z" />
      <circle cx={calm ? 101 : 105} cy={76} r={6.5} fill={C.ink} />
      <circle cx={calm ? 137 : 142} cy={75} r={6.5} fill={C.ink} />
      {calm ? (
        <Line d="M92 128 C106 144 132 144 144 126" w={6} />
      ) : (
        <>
          <Line d="M80 46 L100 38 M134 36 L154 44" w={6} />
          <Shape fill={C.ink} w={4} d="M100 124 C108 114 134 114 140 124 C146 148 96 150 100 124 Z" />
          <Blob fill={C.orange} d="M106 140 C112 132 128 132 133 139 C128 146 112 146 106 140 Z" />
          <Sweat x={24} y={52} r={60} />
          <Sweat x={14} y={82} s={0.8} r={70} />
        </>
      )}
      <Limb d={calm ? "M192 118 C214 132 216 150 206 164" : "M192 116 C214 120 226 106 230 90"} fill={C.sand} w={16} />
      <Glove x={calm ? 28 : 2} y={calm ? 170 : 148} r={calm ? 90 : 110} s={0.75} fill={C.paper} />
      <Glove x={calm ? 206 : 232} y={calm ? 170 : 82} r={calm ? -90 : 76} s={0.75} fill={C.paper} flip />
    </g>
  );
}

export type Who = "supervisor" | "operator" | "analyst" | "owner";

/** The crew. Each stands on y = 430, about 240 wide, facing right. */
export function Person({ who }: { who: Who }) {
  const top = { supervisor: C.paper, operator: C.teal, analyst: C.blue, owner: C.steel }[who];
  const legs = { supervisor: C.teal, operator: C.steelDark, analyst: C.ink, owner: C.ink }[who];
  const wide = who === "owner" ? 1.16 : who === "analyst" ? 0.9 : 1;
  return (
    <g>
      {who === "analyst" ? <Shape fill={C.ink} d="M82 84 C60 110 62 170 50 214 C44 236 66 238 70 218 C84 176 88 150 96 130 Z" /> : null}
      <g transform={`translate(${120 - 120 * wide} 0) scale(${wide} 1)`}>
        <Shape fill={legs} d="M68 290 C64 330 66 366 64 404 L108 404 C112 372 116 350 121 332 C126 352 132 374 134 404 L180 404 C180 366 180 328 174 290 Z" />
        <Shape fill={C.ink} d="M64 402 L108 402 L110 428 L42 428 C40 412 52 408 64 402 Z" />
        <Shape fill={C.ink} d="M136 402 L180 402 C194 406 206 412 204 428 L134 428 Z" />
      </g>
      <Back who={who} fill={top} />
      <g transform={`translate(${120 - 120 * wide} 0) scale(${wide} 1)`}>
        <Shape fill={top} w={6} d="M90 160 C62 168 58 198 60 236 L64 302 C100 312 146 312 178 302 L182 236 C184 196 178 166 150 160 C136 170 104 170 90 160 Z" />
      </g>
      <Clothes who={who} />
      <Head who={who} />
      <Front who={who} fill={top} />
    </g>
  );
}

function Clothes({ who }: { who: Who }) {
  if (who === "operator")
    return (
      <>
        <Shape fill={C.sand} d="M86 196 C104 204 138 204 154 196 L170 356 C140 368 98 368 72 356 Z" />
        <Line d="M88 196 L98 164 M152 196 L144 164" w={5} />
        <Line d="M92 250 L146 250 L144 288 C128 294 106 294 94 288 Z" w={4} />
      </>
    );
  if (who === "supervisor")
    return (
      <>
        <Line d="M121 172 C124 214 124 262 122 304" w={4} />
        <Line d="M102 164 L120 184 L140 164" w={5} />
        <Shape fill={C.paper} w={3.5} d="M140 212 L164 210 L163 236 L141 236 Z" />
        <Line d="M146 206 L147 222 M154 204 L155 222" w={4.5} color={C.orange} />
      </>
    );
  if (who === "analyst")
    return (
      <>
        <Line d="M100 166 C112 190 130 190 142 166" w={5} />
        <Shape fill={C.blue} d="M72 290 C70 316 66 336 62 350 C98 362 146 362 180 350 C174 334 172 314 170 290 Z" />
        <Line d="M82 222 L160 222 M80 236 L162 236" w={5} color={C.paper} />
      </>
    );
  return (
    <>
      <Shape fill={C.paper} d="M102 164 L122 196 L142 164 L150 306 L96 306 Z" />
      <Line d="M124 206 L124 210 M124 236 L124 240 M124 266 L124 270" w={7} />
      <Line d="M98 164 C90 206 90 260 92 306 M146 164 C156 206 158 260 156 306" w={5} />
    </>
  );
}

function Head({ who }: { who: Who }) {
  const hat = who === "supervisor" || who === "operator" || who === "analyst";
  return (
    <g>
      <Shape fill={C.skin} d="M104 140 L104 168 C112 178 132 178 138 168 L138 140 Z" />
      <Shape fill={C.skin} w={4.5} d="M80 96 C64 88 60 116 78 118 Z" />
      <Shape fill={C.skin} w={6} d="M78 88 C76 48 164 46 166 90 C168 134 150 156 122 156 C94 156 80 128 78 88 Z" />
      {who === "owner" ? <Blob d="M76 96 C70 50 106 38 130 42 C156 42 172 60 168 84 C156 66 140 70 122 66 C104 62 92 74 88 96 Z" /> : null}
      <Shape fill={C.paper} w={4} d="M104 92 C104 68 128 68 129 92 C130 114 104 114 104 92 Z" />
      <Shape fill={C.paper} w={4} d="M136 90 C136 70 156 70 157 90 C158 110 136 110 136 90 Z" />
      <circle cx={who === "supervisor" ? 119 : 121} cy={who === "supervisor" ? 102 : 93} r={5.5} fill={C.ink} />
      <circle cx={who === "supervisor" ? 147 : 149} cy={who === "supervisor" ? 100 : 91} r={5.5} fill={C.ink} />
      <Shape fill={who === "operator" ? C.skinDark : C.skin} w={4.5} d="M132 98 C146 90 176 100 172 116 C168 128 146 126 134 118 Z" />
      {who === "supervisor" ? (
        <>
          <Blob d="M94 128 C106 112 130 116 138 122 C150 116 172 120 178 134 C160 140 148 136 140 132 C128 140 106 140 94 128 Z" />
          <Line d="M100 74 L124 70 M138 68 L158 74" w={6} />
        </>
      ) : null}
      {who === "operator" ? (
        <>
          <Line d="M112 130 C122 144 146 144 156 130" w={5.5} />
          <Blob d="M118 134 C126 142 142 142 150 134 L148 139 C140 147 126 147 119 139 Z" fill={C.paper} />
          <Blob d="M86 122 C92 148 108 160 124 158 C110 150 96 138 92 120 Z" />
        </>
      ) : null}
      {who === "analyst" ? (
        <>
          <Line d="M100 92 C100 66 132 66 132 92 C132 118 100 118 100 92 Z M133 90 C134 68 162 68 162 90 C162 114 134 114 133 90 M100 88 L80 84" w={5} />
          <Line d="M118 134 C128 142 142 140 150 130" w={5.5} />
        </>
      ) : null}
      {who === "owner" ? (
        <>
          <Blob d="M104 128 C116 118 132 120 140 124 C150 120 164 122 168 130 C156 134 146 132 140 130 C130 136 114 136 104 128 Z" />
          <Line d="M118 142 C126 148 138 148 146 142" w={5} />
          <Line d="M102 68 L126 64 M136 64 L158 70" w={6} />
        </>
      ) : null}
      {hat ? <Helmet fill={who === "supervisor" ? C.paper : who === "analyst" ? C.paper : C.yellow} shield={who === "operator"} /> : null}
    </g>
  );
}

function Helmet({ fill, shield }: { fill: string; shield?: boolean }) {
  return (
    <g>
      <Shape fill={fill} w={6} d="M70 72 C66 18 172 12 174 68 L192 74 C196 82 188 86 178 84 C144 78 104 78 70 84 C60 84 60 74 70 72 Z" />
      <Line d="M106 64 C108 42 112 32 120 26 M140 63 C140 42 136 32 130 26" w={4.5} />
      {shield ? <Shape fill={C.steel} d="M80 56 C78 30 92 8 124 4 C160 2 186 22 192 46 C192 56 184 58 178 54 C150 34 108 36 80 56 Z" /> : null}
    </g>
  );
}

/** The arm behind the body, and what it holds. */
function Back({ who, fill }: { who: Who; fill: string }) {
  if (who === "operator")
    return (
      <>
        <Line d="M214 96 L214 424" w={13} />
        <Line d="M213 97 L213 422" w={6} color={C.steelDark} />
        <Shape fill={C.steelDark} d="M194 92 C196 70 234 70 236 92 C234 110 196 110 194 92 Z" />
        <Limb d="M166 188 C190 196 204 210 210 226" fill={fill} />
      </>
    );
  return null;
}

/** The arms in front of the body, and what they hold. */
function Front({ who, fill }: { who: Who; fill: string }) {
  if (who === "supervisor")
    return (
      <>
        <Limb d="M76 188 C46 214 40 250 62 270" fill={fill} />
        <Fist x={74} y={274} r={16} fill={C.skin} s={0.9} />
        <Limb d="M168 190 C206 206 214 250 170 246" fill={fill} />
        <Fist x={134} y={240} r={8} fill={C.skin} s={0.9} flip />
        <Line d="M160 230 L162 260" w={14} />
        <Shape fill={C.yellow} w={4.5} d="M146 242 C146 224 174 222 176 241 C176 260 148 262 146 242 Z" />
        <Line d="M161 242 L161 232 M161 242 L168 245" w={3.5} />
      </>
    );
  if (who === "operator")
    return (
      <>
        <Glove x={212} y={232} r={-20} s={0.95} />
        <Limb d="M74 188 C46 220 52 256 82 262" fill={fill} />
        <Glove x={94} y={262} r={4} s={0.95} />
      </>
    );
  if (who === "analyst")
    return (
      <>
        <Shape fill={C.paper} d="M150 196 L226 184 L234 268 L160 278 Z" />
        <Line d="M164 252 L178 238 L190 246 L204 218 L218 210" w={5} color={C.orange} />
        <Line d="M162 212 L200 206" w={4} />
        <Limb d="M86 190 C60 230 90 266 150 256" fill={fill} w={23} />
        <Glove x={158} y={254} r={-6} fill={C.skin} s={0.8} />
      </>
    );
  return (
    <>
      <Limb d="M66 190 C34 220 32 262 62 280" fill={fill} />
      <Fist x={74} y={284} r={14} fill={C.skin} s={0.9} />
      <Limb d="M178 190 C212 220 226 214 222 178" fill={fill} />
      <Shape fill={C.paper} w={4.5} d="M202 122 L238 122 L232 160 L208 160 Z" />
      <Blob fill={C.skinDark} d="M205 130 L233 130 L229 155 L210 155 Z" />
      <Line d="M212 108 C206 100 218 94 212 84 M226 108 C220 100 232 94 226 86" w={4} />
      <Glove x={216} y={162} r={-70} fill={C.skin} s={0.8} />
    </>
  );
}

/** The meter on the wall, awake or not reading. About 180 wide. */
export function Meter({ asleep = false }: { asleep?: boolean }) {
  return (
    <g>
      <Line d="M90 176 C88 206 110 214 106 246" w={12} />
      <Shape fill={C.steel} w={6} d="M14 20 C60 10 128 12 168 20 C176 70 174 130 166 176 C120 184 56 184 14 176 C8 128 8 66 14 20 Z" />
      <Shape fill={C.paper} d="M34 94 C32 34 148 32 148 92 C148 102 146 108 144 112 L38 112 C36 106 34 100 34 94 Z" />
      <Line d="M48 82 L58 86 M62 60 L69 68 M91 50 L91 60 M120 60 L113 68 M134 82 L124 86" w={4.5} />
      <Line d={asleep ? "M90 106 L50 100" : "M90 106 L118 72"} w={7} color={C.orange} />
      {asleep ? (
        <>
          <Line d="M46 134 C54 144 70 144 78 134 M102 134 C110 144 126 144 134 134" w={6} />
          <Line d="M80 162 L100 162" w={6} />
          <Line d="M176 4 L198 4 L178 26 L202 26" w={7} />
        </>
      ) : (
        <>
          <circle cx={62} cy={136} r={8} fill={C.ink} />
          <circle cx={118} cy={136} r={8} fill={C.ink} />
          <Line d="M72 156 C82 166 98 166 108 156" w={6} />
        </>
      )}
    </g>
  );
}

/** Midday sun, the cheap hours. Centred on 0,0, about 260 wide. */
export function Sun({ calm = false }: { calm?: boolean }) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30 + (i % 3) * 3);
  return (
    <g>
      {rays.map((r, i) => (
        <g key={r} transform={`rotate(${r})`}>
          <Shape fill={calm ? C.yellow : C.orange} d={i % 2 ? "M-11 -82 L0 -112 L12 -82 Z" : "M-14 -82 L2 -130 L14 -82 Z"} />
        </g>
      ))}
      <Shape fill={C.yellow} w={6} d="M-74 0 C-76 -98 72 -100 74 -2 C76 96 -72 98 -74 0 Z" />
      <Shape fill={C.ink} w={4} d="M-52 -20 C-50 -28 -8 -28 -4 -20 L4 -20 C8 -28 48 -28 52 -20 C52 8 14 12 4 -10 L-4 -10 C-12 12 -50 10 -52 -20 Z" />
      <Line d="M-40 -14 L-30 -18 M16 -14 L26 -18" w={5} color={C.paper} />
      <Line d="M-28 26 C-12 46 16 46 30 24" w={7} />
    </g>
  );
}

/** A wall clock. Centred on 0,0. `at` is minutes after midnight. */
export function Clock({ at }: { at: number }) {
  const h = ((at / 60) % 12) * 30;
  const m = (at % 60) * 6;
  return (
    <g>
      <Shape fill={C.paper} w={6} d="M-48 0 C-50 -64 48 -64 50 -1 C50 62 -48 64 -48 0 Z" />
      <Line d="M0 -40 L0 -34 M40 0 L34 0 M0 40 L0 34 M-40 0 L-34 0" w={5} />
      <g transform={`rotate(${h})`}>
        <Line d="M0 2 L0 -20" w={8} />
      </g>
      <g transform={`rotate(${m})`}>
        <Line d="M0 4 L0 -31" w={5} />
      </g>
      <circle r={5} fill={C.orange} />
    </g>
  );
}

/** Lines that say something is moving fast to the right. */
export function Whoosh() {
  return <Line d="M0 0 L70 -4 M-26 34 L52 32 M6 68 L60 68" w={6} />;
}
