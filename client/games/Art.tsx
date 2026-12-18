// SPDX-License-Identifier: MIT
import { useId } from 'react'
import { gameInfo, type GameId } from './catalog'
import { range } from './rules'
export const blossoms = ['樱花', '向日葵', '薄荷叶', '蓝莓', '铃兰', '橙子', '草莓', '柠檬']
export function Bloom({ v }: { v: number }) {
  if (v === 8)
    return (
      <g>
        <path d="M0-8Q-9-16-16-6Q-23 9-9 18Q-4 20 0 17Q10 22 16 9Q23-4 11-11Q5-13 0-8Z" fill="#ee625a" />
        <path d="M0-7Q2-14-4-20" stroke="#754736" strokeWidth="3.5" fill="none" />
        <path d="M0-12Q5-25 16-19Q12-8 0-12" fill="#409268" />
        <path d="M-12 3Q-13-3-9-5" fill="none" stroke="#ffcec1" strokeWidth="4" strokeLinecap="round" />
      </g>
    )
  if (v === 0 || v === 1)
    return (
      <g>
        {range(v ? 8 : 5).map((i) => (
          <ellipse
            key={i}
            transform={`rotate(${i * (v ? 45 : 72)})`}
            cy="-10"
            rx={v ? 6.4 : 8.5}
            ry="10"
            fill={v ? '#ffbe3a' : '#ed7698'}
          />
        ))}
        <circle r="8" fill={v ? '#b06a3a' : '#ffe89e'} />
        <circle cx="-2" cy="-3" r="2.5" fill="#fff" opacity=".65" />
      </g>
    )
  if (v === 2)
    return (
      <g>
        <path d="M-11 15Q-23-14 17-19Q22 23-11 15" fill="#4faa71" />
        <path d="M-11 15L14-12Q14 20-11 15" fill="#87ce83" />
        <path d="M-16 19L9-8" stroke="#287d61" strokeWidth="3" strokeLinecap="round" />
      </g>
    )
  if (v === 3)
    return (
      <g>
        <path d="M0-7Q-14-6-13-19Q1-20 0-7" fill="#41995c" />
        {[
          [-8, 2],
          [8, 0],
          [1, 10],
        ].map(([cx, cy], i) => (
          <g transform={`translate(${cx} ${cy})`} key={i}>
            <circle r="10" fill={['#8095df', '#6475c9', '#505eb6'][i]} />
            <circle cx="-3" cy="-3" r="2.8" fill="#c9def8" />
          </g>
        ))}
      </g>
    )
  if (v === 4)
    return (
      <g>
        <path d="M-16 12Q-11-18 10-11" fill="none" stroke="#428663" strokeWidth="3" />
        <path d="M-8 12Q-3 6-3 0Q6-16 14 0L20 12Q14 18 11 12Q6 19 2 12Q-3 18-8 12" fill="#9b7ecb" />
        <path d="M-17 18Q-21 1-9 5Q-11 18-17 18" fill="#64ae79" />
      </g>
    )
  return (
    <g>
      <path
        d={
          v === 6
            ? 'M-16-1Q-20-15 0-12Q20-15 16-1Q12 16 0 19Q-12 16-16-1'
            : 'M-17 1A17 16 0 1 0 17 1A17 16 0 1 0-17 1'
        }
        fill={v === 5 ? '#ff903f' : v === 6 ? '#ee5d58' : '#edc73f'}
      />
      <path d="M0-11Q-10-7-13-18Q1-21 0-11Q6-23 15-19Q11-8 0-11" fill="#358766" />
      {v === 6 ? (
        [-8, 0, 8, -4, 4].map((x, i) => <circle key={i} cx={x} cy={i < 3 ? -1 : 7} r="1.6" fill="#fff4bb" />)
      ) : (
        <path
          d="M-11 0Q-10-6-6-7"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          opacity=".6"
        />
      )}
    </g>
  )
}
export function Piece({ v }: { v: number }) {
  return (
    <svg viewBox="-23 -23 46 46" aria-hidden="true">
      <Bloom v={v} />
    </svg>
  )
}
export function Cloud({ x, y, w = 88 }: { x: number; y: number; w?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${w / 88})`}>
      <path d="M-37 0Q-48-2-42-16Q-38-24-23-22Q-14-47 3-36Q16-37 20-22Q38-26 43-13Q48 0 34 0Z" fill="#fff" />
      <path d="M-43-9Q-40-1-16-6Q7-2 42-9Q44 1 33 2H-31Q-43 0-43-9" fill="#d5eafa" />
    </g>
  )
}
export function Bunny() {
  return (
    <g>
      <path
        d="M-15-24Q-27-52-14-49Q-8-49-4-27L3-25Q4-56 15-50Q24-47 12-23"
        fill="#fffaf2"
        stroke="#b68869"
        strokeWidth="2"
      />
      <path d="M-12-40L-9-30M11-41L8-30" stroke="#f7b097" strokeWidth="4" strokeLinecap="round" />
      <rect x="-19" y="-30" width="38" height="31" rx="15" fill="#fffaf2" stroke="#b68869" strokeWidth="2" />
      <circle cx="-5" cy="-17" r="2.3" fill="#543d39" />
      <circle cx="10" cy="-17" r="2.3" fill="#543d39" />
      <path d="M0-12Q3-8 6-12" stroke="#623f35" fill="none" strokeLinecap="round" />
      <ellipse cx="-11" cy="-11" rx="4" ry="2.7" fill="#f7a79c" />
      <ellipse cx="14" cy="-11" rx="3.5" ry="2.7" fill="#f7a79c" />
      <path d="M-13-3L-31-9L-28 0L-39 1Q-28 9-13-3" fill="#ef745e" />
    </g>
  )
}
export function Mole() {
  return (
    <g>
      <path d="M-34 0V-27A34 32 0 0 1 34-27V0Z" fill="#99624e" />
      <ellipse cy="-14" rx="23" ry="16" fill="#f4c19b" />
      <rect x="-6" y="-17" width="12" height="11" fill="white" rx="2" />
      <ellipse cy="-24" rx="11" ry="7.5" fill="#5d3b35" />
      <ellipse cx="-3" cy="-26" rx="4" ry="2" fill="#a27863" />
      {[-1, 1].map((x) => (
        <g key={x}>
          <circle cx={x * 15} cy="-35" r="4" fill="#302622" />
          <circle cx={x * 15 - 1} cy="-36" r="1.5" fill="white" />
          <ellipse cx={x * 23} cy="-22" rx="6" ry="4" fill="#e99479" />
          <ellipse cx={x * 26} cy="-1" rx="11" ry="7" fill="#e7ad84" />
        </g>
      ))}
    </g>
  )
}
export function Landscape() {
  return (
    <g>
      <path fill="#bae4ed" d="M0 0H300V300H0Z" />
      <circle cx="204" cy="68" r="36" fill="#fff2bc" />
      <Cloud x={60} y={62} w={74} />
      <Cloud x={265} y={49} w={50} />
      <path d="M0 173L97 39L176 139L223 91L300 169V221H0Z" fill="#75a7b7" />
      <path d="M55 97L97 39L139 93L110 79L90 91L81 77Z" fill="#f6faf5" />
      <path d="M0 138Q80 120 181 193L300 146V216H0Z" fill="#609a7e" />
      <path d="M0 188H300V300H0Z" fill="#60b9c2" />
      <path d="M0 236L175 210L87 188H0ZM300 161L133 188L300 202Z" fill="#306e5e" />
      <path d="M0 267Q70 223 152 269Q239 229 300 234V300H0Z" fill="#8bbc78" />
      <path d="M117 231H182M155 217H228M193 248H230" stroke="#d9f3e4" strokeWidth="5" strokeLinecap="round" />
      {[14, 49, 278, 78, 245].map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${x > 180 ? 191 : 211}) scale(${1.28 - 0.14 * i})`}
          d="M0-72L-21-28H-13L-26-4H26L13-28H21Z"
          fill="#215949"
        />
      ))}
    </g>
  )
}
export const blockColors = ['#477da4', '#69b2b8', '#70b48c', '#e7b04e', '#e98957', '#cf6276']
export function Brick({ x, y, w, i }: { x: number; y: number; w: number; i: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="20" rx="4" fill={blockColors[i % 6]} />
      <path d={`M${x} ${y + 16}h${w}`} stroke="#000" opacity=".12" strokeWidth="5" />
    </g>
  )
}
export function Flag() {
  return (
    <g>
      <path d="M-10 18V-20M-18 18H1" stroke="#65574d" strokeWidth="4" strokeLinecap="round" />
      <path d="M-8-20L18-10L-8 0Z" fill="#ed6349" />
    </g>
  )
}
const glints = [
  [37, 49],
  [77, 102],
  [236, 36],
  [266, 89],
  [64, 24],
  [211, 112],
]
function Vignette({ id }: { id: GameId }) {
  switch (id) {
    case 'bloom':
      return (
        <g transform="rotate(-10 150 70)">
          {[2, 0, 5, 1, 1, 1].map((v, i) => (
            <g key={i} transform={`translate(${104 + 46 * (i % 3)} ${i < 3 ? 44 : 90})`}>
              <rect x="-21" y="-21" width="42" height="42" fill="#fff" rx="11" />
              <Bloom v={v} />
            </g>
          ))}
        </g>
      )
    case 'jump':
      return (
        <>
          <circle cx="224" cy="36" r="21" fill="#fff0b2" />
          <Cloud x={94} y={121} w={106} />
          <Cloud x={218} y={98} w={91} />
          <path d="M98 89Q144-15 216 62" fill="none" stroke="#699db6" strokeWidth="2" strokeDasharray="5 6" />
          <g transform="translate(146 68) rotate(11)">
            <Bunny />
          </g>
        </>
      )
    case 'pairs':
      return (
        <>
          {[-1, 1, 0].map((x) => (
            <g key={x} transform={`translate(${150 + x * 53} ${69 + Math.abs(x) * 5}) rotate(${x * 16})`}>
              <rect x="-35" y="-46" width="70" height="92" rx="10" fill="#c5afd9" />
              <rect x="-35" y="-49" width="70" height="92" rx="10" fill="white" />
              {x === 1 ? (
                <>
                  <rect x="-30" y="-44" width="60" height="82" rx="7" fill="#9373be" />
                  <text textAnchor="middle" y="9" fontSize="34" fontWeight="700" fill="white">
                    ?
                  </text>
                </>
              ) : (
                <g transform="scale(1.42)">
                  <Bloom v={6} />
                </g>
              )}
            </g>
          ))}
        </>
      )
    case 'snake':
      return (
        <>
          <path
            d="M66 98H108Q121 98 121 85V49Q121 36 134 36H159Q171 36 171 49V73"
            fill="none"
            stroke="#479965"
            strokeWidth="30"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {[83, 105, 146].map((x) => (
            <circle key={x} cx={x} cy={x < 110 ? 98 : 36} r="6" fill="#8ad17b" />
          ))}
          <rect x="149" y="58" height="39" width="51" rx="19" fill="#26865a" />
          <circle cx="181" cy="70" r="6" fill="white" />
          <circle cx="183" cy="70" r="3" />
          <path d="M198 82l14 3" stroke="#e57068" strokeWidth="4" />
          <g transform="translate(235 86)">
            <Bloom v={8} />
          </g>
        </>
      )
    case 'slide':
      return (
        <g transform="translate(92 9) scale(.38)">
          <Landscape />
          {[100, 200].map((x) => (
            <path key={x} stroke="white" strokeWidth="7" d={`M${x} 0V300M0 ${x}H300`} />
          ))}
          <rect x="200" y="100" width="100" height="100" fill="#fff" />
          <g transform="translate(242 89) rotate(13)">
            <rect width="100" height="100" fill="#bae4ed" stroke="white" strokeWidth="5" />
            <path d="M0 39L23 0L100 61V100H0Z" fill="#75a7b7" />
            <path d="M0 83L100 61V100H0Z" fill="#306e5e" />
          </g>
        </g>
      )
    case 'tower':
      return (
        <>
          <circle cx="213" cy="65" r="38" fill="#fff7d0" />
          {[86, 91, 83, 96, 64].map((x, i) => (
            <Brick x={x} key={i} y={107 - i * 20 - (i === 4 ? 11 : 0)} w={132 - i * 9} i={i} />
          ))}
        </>
      )
    case 'sudoku':
      return (
        <g transform="translate(145 67) rotate(-8)">
          {'719483256'.split('').map((v, i) => (
            <g key={i} transform={`translate(${((i % 3) - 1) * 37} ${(Math.floor(i / 3) - 1) * 37})`}>
              <rect x="-17" y="-17" width="34" height="34" rx="6" fill={i === 4 ? '#5184cc' : 'white'} />
              <text
                textAnchor="middle"
                y="8"
                fontSize="22"
                fill={i === 4 ? '#fff' : '#345584'}
                fontWeight={600}
              >
                {v}
              </text>
            </g>
          ))}
          <g transform="translate(91 -34) rotate(32)">
            <rect width="15" height="83" fill="#eba23e" rx="4" />
            <path d="M0 80L7 100L15 80" fill="#ae7345" />
            <path stroke="#f99c95" strokeWidth="9" d="M0 3H15" />
          </g>
        </g>
      )
    case 'mole':
      return (
        <>
          <ellipse cx="150" cy="106" rx="90" ry="15" fill="#a7bb65" />
          <ellipse cx="148" cy="99" rx="55" ry="12" fill="#775649" />
          <g transform="translate(149 98) scale(1.31)">
            <Mole />
          </g>
          <g transform="translate(70 79)">
            <Bloom v={1} />
          </g>
          <g transform="translate(224 92) scale(.83)">
            <Bloom v={2} />
          </g>
        </>
      )
    case 'five':
      return (
        <g transform="translate(150 67) rotate(9)">
          <rect x="-77" y="-51" width="154" height="102" rx="8" fill="#e0ad6c" />
          {range(7).map((i) => (
            <path
              key={i}
              d={`M${-66 + i * 22} -44V44 ${i < 5 ? 'M-66 ' + (i * 22 - 44) + 'H66' : ''}`}
              stroke="#b5844e"
              strokeWidth="1"
            />
          ))}
          {[9, 10, 11, 15, 17, 18, 23, 24, 25].map((v, i) => (
            <g key={i} transform={`translate(${(v % 7) * 22 - 66} ${Math.floor(v / 7) * 22 - 44})`}>
              <circle cy="2" r="10" fill="#835327" />
              <circle r="10" fill={[0, 3, 5, 6].includes(i) ? '#fffef5' : '#273544'} />
              <circle cx="-3" cy="-4" r="3.3" fill="white" opacity=".26" />
            </g>
          ))}
        </g>
      )
    case 'maze':
      return (
        <g transform="translate(150 67)">
          <rect x="-77" y="-54" width="154" height="108" rx="14" fill="#5863a1" />
          <path
            d="M-73-11H-24V11H20V-31M-45-50V-30M-1-50V-10M46-10V-30H73M46-10H73M-51 53V13H-72M-21 32H47V11H73M1 31V51"
            fill="none"
            stroke="#c5c8ec"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M-58-29H-22V-20H6V0H-34V39"
            fill="none"
            stroke="#ffdf7b"
            strokeWidth="3"
            strokeDasharray="3 4"
          />
          <circle cx="-58" cy="-29" r="8" fill="#fff" />
          <path d="M33-32l5 11 12 3-10 9 2 13-10-6-12 6 3-13-9-9 13-3Z" fill="#ffe284" />
        </g>
      )
    case 'merge':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${92 + i * 57} ${i === 1 ? 53 : 82}) rotate(${(i - 1) * 11})`}>
              <rect
                x="-30"
                y="-31"
                width="60"
                height="62"
                rx="13"
                fill={['#76b99b', '#278473', '#e0a64a'][i]}
              />
              <text y="11" textAnchor="middle" fill="white" fontWeight="680" fontSize="33">
                {i + 1}
              </text>
              <g transform="translate(0 -34) scale(.55)">
                <Bloom v={2} />
              </g>
            </g>
          ))}
        </>
      )
    case 'mines':
      return (
        <g transform="rotate(-7 150 67)">
          {range(8).map((i) => (
            <g key={i} transform={`translate(${87 + (i % 4) * 42} ${47 + Math.floor(i / 4) * 42})`}>
              <rect x="-19" y="-17" width="38" height="39" rx="6" fill="#62a7bc" />
              <rect
                x="-19"
                y="-20"
                width="38"
                height="38"
                fill={[0, 1, 3, 5].includes(i) ? '#f4fbff' : '#81cad9'}
                rx="6"
              />
              {[1, 3, 5].includes(i) && (
                <text y="8" textAnchor="middle" fontSize="24" fill="#307993" fontWeight="700">
                  {i === 5 ? 2 : 1}
                </text>
              )}
              {i === 2 && (
                <g transform="translate(0 -7) scale(1.4)">
                  <Flag />
                </g>
              )}
            </g>
          ))}
        </g>
      )
  }
}
export function Cover({ id }: { id: GameId }) {
  const info = gameInfo(id),
    gradient = useId()
  return (
    <div className="gameCover" style={{ background: info.sky }}>
      <svg viewBox="0 0 300 134" aria-hidden="true">
        <defs>
          <radialGradient id={gradient}>
            <stop stopColor="white" stopOpacity=".65" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="148" cy="65" rx="150" ry="106" fill={'url(#' + gradient + ')'} />
        {glints.map(([x, y], i) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${i % 2 ? 0.72 : 1})`}
            fill={i % 3 ? 'white' : info.tone}
            opacity={i % 3 ? 0.9 : 0.36}
            d="M0-9 Q1-1 8 0Q1 1 0 9Q-1 1-8 0Q-1-1 0-9"
          />
        ))}
        <g className="vignette">
          <Vignette id={id} />
        </g>
      </svg>
    </div>
  )
}
