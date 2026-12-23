import { useId, type CSSProperties } from "react";

/* A spot-ink edition of the price sheet's two-slot cooler. The projection
   is retained, but the blades carry broad faces and the metal edges are
   cut for a roughly 145px-wide impression rather than the full engraving. */
export default function GpuCenterMark() {
  const id = `gpu-${useId()}`;
  return (
    <svg
      viewBox="0 0 260 160"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <pattern id={`${id}-bed`} width="11" height="11" patternUnits="userSpaceOnUse">
          <circle cx="5.5" cy="5.5" r="1.6" fill="#7d7669" />
        </pattern>
        <pattern id={`${id}-halo`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="3.5" cy="3.5" r="1.9" fill="#d39b61" />
        </pattern>
        <pattern id={`${id}-fins`} width="12" height="26" patternUnits="userSpaceOnUse">
          <path d="M3 0V26" stroke="#87999a" strokeWidth="3" />
        </pattern>
        <pattern id={`${id}-pins`} width="10" height="20" patternUnits="userSpaceOnUse">
          <path d="M2 0V20" stroke="#e8b57c" strokeWidth="6" />
        </pattern>
        <g id={`${id}-blade`}>
          <path
            d="M-7-21C-26-35-36-56-26-75Q-11-82 6-80C-5-63-3-45 11-28L7-21Z"
            fill="#83999b"
          />
          <path d="M-24-74Q-10-81 5-79C-3-65-4-53 0-43Q-15-53-24-74Z" fill="#b7c2bd" />
          <path d="M-24-68C-28-53-18-37-7-29" stroke="#435d64" strokeWidth="3.3" />
        </g>
        <g id={`${id}-fan`}>
          <circle r="95" fill="#0b1317" stroke="#41595f" strokeWidth="3" />
          <circle r="89" stroke="#a2b2b0" strokeWidth="4.5" />
          <path d="M-85-26A89 89 0 0 1 26-85" stroke="#d2d4c9" strokeWidth="4.5" />
          <use href={`#${id}-blade`} />
          <use href={`#${id}-blade`} transform="rotate(40)" />
          <use href={`#${id}-blade`} transform="rotate(80)" />
          <use href={`#${id}-blade`} transform="rotate(120)" />
          <use href={`#${id}-blade`} transform="rotate(160)" />
          <use href={`#${id}-blade`} transform="rotate(200)" />
          <use href={`#${id}-blade`} transform="rotate(240)" />
          <use href={`#${id}-blade`} transform="rotate(280)" />
          <use href={`#${id}-blade`} transform="rotate(320)" />
          <circle r="25" fill="#17282e" stroke="#c4ccc4" strokeWidth="4.5" />
          <circle r="16" fill="#293e44" />
          <path d="M-12-10A16 16 0 0 1 10-12" stroke="#809497" strokeWidth="3" />
        </g>
      </defs>

      {/* The printed field and one warm overprint belong to the catalogue. */}
      <ellipse cx="130" cy="80" rx="110" ry="64" fill={`url(#${id}-bed)`} opacity="0.09" />
      <ellipse
        className="gem-halo"
        style={{ "--halo-opacity": 0.14 } as CSSProperties}
        cx="114"
        cy="111"
        rx="78"
        ry="31"
        transform="rotate(-7 114 111)"
        fill={`url(#${id}-halo)`}
        opacity={0.14}
      />

      <g transform="matrix(.38 -.0456 .0532 .3344 38 58)">
        {/* Two registration crosses and an interrupted lower datum. */}
        <g stroke="#52676b" strokeWidth="2.6">
          <path d="M-61 3H-37M-49-9V15M438-39H478M458-51V-27" />
          <path d="M-32 222H58M330 222H467" strokeDasharray="11 10" />
        </g>

        {/* A narrow return lip, open fin packs, then the socket cut into them. */}
        <path d="M-23-28H405L432-18V166L414 176H-23Z" fill="#23363c" stroke="#8b9c9d" strokeWidth="3.5" />
        <path d="M-23-28H405L432-18H-17Z" fill="#829597" stroke="#b5c0bb" strokeWidth="2.5" />
        <path d="M-17-18H429L458 4H8Z" fill="#101d22" />
        <g transform="matrix(1 0 1.18 1 -15 -18)">
          <path d="M10 0H171V21H10ZM190 0H276V21H190ZM335 0H428V21H335Z" fill={`url(#${id}-fins)`} />
          <path d="M177 0V21M282 0V21M329 0V21" stroke="#647a7e" strokeWidth="5" />
        </g>
        <path d="M22-10H124Q135-10 145 0M210-10H250L262 0M345-10H400" stroke="#a8b6b4" strokeWidth="4" />
        <g transform="matrix(1 0 1.18 1 275 -20)">
          <path d="M0 0H43V20H0Z" fill="#0b1317" stroke="#b3c1be" strokeWidth="3" />
          <path d="M6 6H9M16 6H19M26 6H29M36 6H39M6 14H9M16 14H19M26 14H29M36 14H39" stroke="#657d82" strokeWidth="4" />
          <path d="M15 0V-5H28V0" stroke="#b3c1be" strokeWidth="3" />
        </g>

        {/* The bracket is deliberately brighter than the recessed end wall. */}
        <path d="M-32-37H-13L9-18V209L-2 221H-17V4L-32-8Z" fill="#52686e" stroke="#bcc5bf" strokeWidth="4" />
        <path d="M-32-37H-13L-2-27H-22Z" fill="#bdc7c0" />
        <path d="M-11 21V57M-3 27V63M-11 156V185M-3 162V191" stroke="#17282e" strokeWidth="4" />
        <path d="M-12 73L2 81V97L-12 89ZM-12 100L2 108V124L-12 116ZM-12 127L2 135V149L-12 141Z" fill="#0b1317" />
        <path d="M-17 202H8" stroke="#a7b6b5" strokeWidth="4" />

        {/* Two banks of contacts, a real break at the key and a retention foot. */}
        <path d="M17 184H430V209H318L312 216H305V226H292V217H72V208H17Z" fill="#22383b" stroke="#71898b" strokeWidth="3.5" />
        <path d="M80 207V228H118V207ZM131 207V228H288V207Z" fill="#714f31" />
        <path d="M80 210V227H118V210ZM131 210V227H288V210Z" fill={`url(#${id}-pins)`} />
        <path d="M80 208H118M131 208H288" stroke="#d39b61" strokeWidth="5" />

        {/* The shroud keeps the long bright top edge of the large drawing. */}
        <path d="M429-18L455 1 470 17V178L453 199 428 174Z" fill="#32494f" stroke="#82979a" strokeWidth="3.5" />
        <path d="M11 0H443L462 18V179L442 199H19L3 183V12Z" fill="#1b2e34" stroke="#bcc7c1" strokeWidth="5" />
        <path
          d="M11 13L21 5H81L63 19 28 53 10 66ZM10 135L30 149 69 187 81 194H22L10 182ZM383 5H440L456 21V65L437 49 411 22ZM455 134V176L438 193H384L402 180 435 150Z"
          fill="#41585e"
        />
        <path d="M183 5H280L253 25 241 70H223L210 25ZM183 194H280L253 174 241 129H223L210 174Z" fill="#344c52" />
        <path d="M210 10L226 34 232 61 238 34 254 10M210 189L226 165 232 138 238 165 254 189" stroke="#82979a" strokeWidth="3.5" />
        <use href={`#${id}-fan`} transform="translate(119 99.5)" />
        <use href={`#${id}-fan`} transform="translate(345 99.5) rotate(17)" />
        <g fill="#142329" stroke="#9aacab" strokeWidth="2.8">
          <circle cx="21" cy="15" r="5" />
          <circle cx="21" cy="184" r="5" />
          <circle cx="442" cy="15" r="5" />
          <circle cx="442" cy="184" r="5" />
          <circle cx="232" cy="99.5" r="5" />
        </g>
        <path d="M21 0H443L462 18M3 183L19 199H72" stroke="#d8d9cd" strokeWidth="4" />
        <path d="M14 80V119M450 80V119" stroke="#768e91" strokeWidth="4" />
      </g>
    </svg>
  );
}
