import { Link } from 'react-router-dom';
import { BackBar } from './EntryForm';

const OPERATOR = 'Jiyoung Chung';
export const CONTACT = 'jjyoung711@gmail.com';
const UPDATED = 'January 2, 2027';

export function Privacy() {
  return (
    <div className="page narrow prose">
      <BackBar title="Privacy" />
      <h2>Privacy Policy</h2>
      <p className="subtle">Last updated: {UPDATED}</p>
      <p>Kimchi Rating is run by {OPERATOR}. This page explains, in plain words, what the app stores and who can see it.</p>

      <h3>Signing in</h3>
      <p>You need to sign in to use Kimchi Rating: with a Google account, with a code we send to your email address, or, in the iPhone app, with an Apple account. Titles saved on this device by older versions of the app without an account can be copied into your account after you sign in.</p>

      <h3>With an account</h3>
      <ul>
        <li>We use Google sign-in, email codes and (in the iPhone app) Sign in with Apple, through our hosting provider Supabase. We receive your email address and account ID and, with Google or Apple, your name. Sign-in codes are sent to you through Gmail. With Apple you can choose to hide your email address. We never receive your password.</li>
        <li>Your diary entries are stored in our Supabase database so you can use them on other devices. A copy is also kept on your device so the app works offline. When you sign out, that device copy is removed once everything has gone online.</li>
        <li>Your email address is never shown to other people.</li>
      </ul>

      <h3>What other people can see</h3>
      <ul>
        <li>When you are signed in, everything you save is public. Anyone can see your nickname, the titles you saved, your Kimchi Ratings, your reviews, genres, moods and where you watched.</li>
        <li>Your Kimchi Ratings are included in Community Ranking, and your reviews are shown on each title’s Community page under your nickname.</li>
        <li>Your email address is never shown. Private notes written in older versions of the app are never shown.</li>
        <li>To remove something from public view, delete the title, or delete your account in Settings.</li>
      </ul>

      <h3>Other data</h3>
      <ul>
        <li>Small settings (last content type, country, favourite services) are stored in your browser.</li>
        <li>We do not use advertising or tracking cookies.</li>
        <li>Our hosting providers: Cloudflare (website) and Supabase (sign-in and database). Your data is stored in the United States.</li>
      </ul>

      <h3>Your choices</h3>
      <ul>
        <li>Export your diary at any time from Settings.</li>
        <li>Delete your account from Settings. This deletes your online diary and profile at once. Copies in our hosting provider’s backups are removed within 30 days.</li>
        <li>Can’t open the app? Email {CONTACT} from the email address you sign in with and we will delete your account for you.</li>
        <li>Questions or requests: {CONTACT}.</li>
      </ul>
      <p><Link to="/terms">Terms of Use</Link></p>
    </div>
  );
}

export function Terms() {
  return (
    <div className="page narrow prose">
      <BackBar title="Terms" />
      <h2>Terms of Use</h2>
      <p className="subtle">Last updated: {UPDATED}</p>
      <p>By using Kimchi Rating you agree to these terms. The app is provided by {OPERATOR}.</p>
      <h3>The service</h3>
      <ul>
        <li>Kimchi Rating is a free personal diary for K-content. It may change or stop. We will try to give notice so you can export your diary.</li>
        <li>The title list and “Where can I watch?” information may be incomplete or out of date. Please check with the service before you plan to watch.</li>
        <li>We do not host or stream any videos.</li>
      </ul>
      <h3>Your content</h3>
      <ul>
        <li>You own your notes, reviews and ratings. By saving them while signed in, you allow us to show them to others as described in the Privacy Policy.</li>
        <li>There is zero tolerance for objectionable content or abusive users. Do not post reviews that are unlawful, hateful, harassing, sexually explicit, or share other people’s private information.</li>
        <li>You can report any review, or block the person who wrote it, from the ⋯ button next to the review. We review reports within 24 hours, remove content that breaks these rules, and remove the accounts of people who post it.</li>
      </ul>
      <h3>Liability</h3>
      <p>The app is provided “as is”. To the extent the law allows, we are not responsible for lost data; please keep a backup. These terms are governed by the laws of the Republic of Korea.</p>
      <h3>Contact</h3>
      <p>{CONTACT}</p>
      <p><Link to="/privacy">Privacy Policy</Link></p>
    </div>
  );
}
