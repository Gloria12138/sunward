import { recorded } from '../shared/growth'
import type { Task } from '../shared/domain'
import type { Win } from '../shared/life'
export function treeStats(data: { tasks: Task[]; wins: Win[] }) {
  const done = data.tasks.filter((t) => recorded(t) && t.status === 2)
  return {
    count: done.length + data.wins.length,
    blossoms: done.filter((t) => t.category === 3).length,
    fruits: done.filter((t) => t.category === 1).length,
    birds: data.wins.length + done.filter((t) => t.category === 4).length,
  }
}
import { useId } from 'react'
import { stageOf } from '../shared/life'
// The same branches remain in place as the crown grows.
const twigs = [
  [110, 89, -54, 1],
  [145, 82, 50, 1],
  [105, 65, -28, 1],
  [149, 58, 33, 1],
  [130, 43, 4, 1],
  [94, 98, -68, 2],
  [85, 83, -48, 2],
  [162, 90, 61, 2],
  [168, 70, 43, 2],
  [101, 54, -32, 2],
  [68, 103, -67, 3],
  [67, 67, -56, 3],
  [90, 40, -31, 3],
  [151, 32, 20, 3],
  [184, 53, 38, 3],
  [194, 92, 60, 3],
  [100, 118, -72, 4],
  [168, 114, 66, 4],
  [114, 26, -20, 4],
  [199, 68, 57, 4],
  [62, 90, -60, 4],
]
const palette = ['#287b60', '#579966', '#97bd6e', '#6aad70', '#a8c97a', '#328666']
export function Tree({
  count,
  blossoms = 0,
  fruits = 0,
  birds = 0,
}: {
  count: number
  blossoms?: number
  fruits?: number
  birds?: number
}) {
  const id = useId()
  const stage = stageOf(count),
    size = [0.74, 0.84, 0.9, 0.96, 1, 1][stage]
  const visibleTwigs = twigs.filter(
    (t, i) => t[3] <= stage || (i === 5 && count >= 3) || (i === 7 && count >= 4),
  )
  const flowers = [
    [96, 73],
    [156, 64],
    [116, 49],
    [81, 96],
    [177, 91],
    [146, 103],
    [86, 50],
    [165, 39],
  ]
  return (
    <svg
      viewBox="0 0 260 192"
      preserveAspectRatio="xMidYMax meet"
      className="growthTree"
      role="img"
      aria-label={'成长树，累计 ' + count + ' 份收获'}
    >
      <defs>
        <linearGradient id={id + 'a'} x2=".8" y2="1">
          <stop stopColor="#fed27c" />
          <stop offset="1" stopColor="#fff4c9" />
        </linearGradient>
        <linearGradient id={id + 'b'} x2=".15" y2="1">
          <stop stopColor="#b9d881" />
          <stop offset="1" stopColor="#368967" />
        </linearGradient>
      </defs>
      <circle cx="181" cy="64" r="35" fill={'url(#' + id + 'a)'} opacity=".8" />
      <g fill="#fff" opacity=".92">
        <path d="M8 68Q12 58 25 59Q40 34 54 58Q69 56 73 68Z" />
        <path d="M184 81Q193 70 203 73Q218 53 230 72Q243 70 251 81Z" />
      </g>
      <path
        d="M-160 153Q-41 186 0 160Q56 119 125 151Q196 111 260 150Q340 181 440 130V192H-160Z"
        fill="#daeacf"
      />
      <path
        d="M-160 186Q-53 137 0 143Q78 147 117 168Q230 129 260 147Q350 161 440 181V192H-160Z"
        fill="#badbbd"
      />
      <path d="M-160 184Q-50 184 0 174Q114 142 260 173Q350 190 440 170V192H-160Z" fill="#92c5a1" />
      <ellipse cx="129" cy="167" rx="55" ry="6" fill="#50896d" opacity=".3" />
      {stage === 0 ? (
        <g>
          <path d="M130 166Q137 137 120 109" fill="none" stroke="#498657" strokeWidth="5" />
          <path
            d="M129 139Q79 144 83 94Q128 94 129 139M132 150Q133 103 180 103Q179 146 132 150"
            fill={'url(#' + id + 'b)'}
          />
          <path d="M130 143L94 106M131 151L169 115" stroke="#effacb" fill="none" strokeWidth="2" />
        </g>
      ) : (
        <g transform={'translate(130 168) scale(' + size + ') translate(-130 -168)'}>
          {visibleTwigs.map(([x, y, angle], k) => (
            <g key={k} transform={'translate(' + x + ' ' + y + ') rotate(' + angle + ')'}>
              <path
                d="M-9 23Q-38 10 -25 -11Q-21 -27 -5 -23Q12 -36 24 -17Q36 -6 26 11Q19 26 -9 23"
                fill={'url(#' + id + 'b)'}
              />
            </g>
          ))}
          <path
            d="M107 169Q133 157 120 115Q105 113 83 83Q107 107 122 106L129 51L134 108Q146 101 167 77Q150 108 135 117Q128 162 153 168Q126 164 107 169"
            fill="#82664c"
          />
          <path d="M120 164Q132 159 127 119L131 95Q128 152 134 164Z" fill="#b78a5a" />
          <path
            d={
              stage === 1
                ? 'M123 113 Q105 112 100 98 M134 114Q156 110 161 87'
                : 'M126 101Q116 73 95 58M133 97L170 58M125 117L79 100M135 119L185 94'
            }
            fill="none"
            stroke="#846649"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {visibleTwigs.map(([x, y, angle], k) => (
            <g key={k} transform={'translate(' + x + ' ' + y + ') rotate(' + angle + ')'}>
              {[-70, -21, 24, 74].map((a, j) => (
                <path
                  key={a}
                  d="M0 7Q-17 -8 0 -24Q16 -8 0 7"
                  transform={'rotate(' + a + ') scale(' + (0.71 + ((j + k) % 4) * 0.09) + ')'}
                  fill={palette[(j + k) % palette.length]}
                />
              ))}
              <path d="M-2 -5Q-11 -10 -7 -16Q-1 -13 -2 -5" fill="#dbeb99" />
            </g>
          ))}
          {flowers
            .slice(0, Math.min(stage === 1 ? 3 : 8, (stage >= 4 ? 5 : 0) + blossoms))
            .map(([x, y], i) => (
              <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse
                    key={a}
                    cy="-4"
                    rx="3"
                    ry="4"
                    transform={'rotate(' + a + ')'}
                    fill={i % 2 ? '#ffd7c4' : '#fff9dc'}
                  />
                ))}
                <circle r="2.8" fill="#ec9a37" />
              </g>
            ))}
          {[
            [135, 80],
            [105, 86],
            [150, 48],
            [167, 99],
            [77, 67],
            [196, 79],
          ]
            .slice(0, Math.min(stage === 1 ? 1 : 6, stage === 5 ? 6 : fruits))
            .map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r="7" fill="#f0a13e" />
                <circle cx={x - 2} cy={y - 2} r="2" fill="#fff2a3" />
              </g>
            ))}
        </g>
      )}
      {[
        [30, 42],
        [47, 30],
        [219, 28],
        [233, 41],
      ]
        .slice(0, Math.min(4, birds))
        .map(([x, y], i) => (
          <path
            key={i}
            d="M-8 -4Q-2 -4 0 0Q1 -5 7 -6"
            fill="none"
            stroke="#407765"
            strokeWidth="2"
            strokeLinecap="round"
            transform={'translate(' + x + ' ' + y + ')'}
          />
        ))}
      {[28, 54, 90, 172, 207, 221].map((x, i) => (
        <g key={x} transform={'translate(' + x + ' ' + (174 - (i % 3) * 6) + ')'}>
          <path d="M0 1Q3 -12 9 -8M0 0Q-6 -15 -9 -10" stroke="#478c5f" strokeWidth="2" fill="none" />
          <circle cy="-8" r="3" fill={i % 2 ? '#fff4c5' : '#ffcb6e'} />
        </g>
      ))}
    </svg>
  )
}
