import {depth} from './depth';

// Separate planes give the bow and lid their own relief above the letter.
export function Logo(){
  return <span className="gift-mark" aria-hidden="true" {...depth}>
    <span>
      <svg viewBox="0 0 100 100">
        <path d="M17 45V90Q17 94 21 94H80Q84 94 84 90V68H36V77H84" fill="#fffae3"/>
        <path d="M36 77V68H84V77Z" fill="#ffcf00"/>
        <path d="M24 73V84Q24 87 28 87H34M40 87h.4"/>
      </svg>
      <svg viewBox="0 0 100 100">
        <rect x="12" y="30" width="77" height="19" rx="3" fill="white"/>
        <path d="M16 36H87V47H16Z" fill="#ffcb00" stroke="none"/>
        <path d="M71 42H81" stroke="white" strokeWidth="2"/>
      </svg>
      <svg viewBox="0 0 100 100">
        <path d="M50 30Q18 21 31 6Q43 -3 50 30Q57 -3 69 6Q82 21 50 30Z" fill="#d45098"/>
        <path d="M4 13L10 11L12 3L14 11L21 13L14 15L12 23L10 15Z" stroke="none" fill="#ffbc00"/>
        <path d="M82 18L88 16L90 10L92 16L98 18L92 20L90 26L88 20Z" stroke="none" fill="#211714"/>
      </svg>
    </span>
  </span>
}
