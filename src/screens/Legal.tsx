import { Link } from 'react-router-dom';
import { BackBar } from './EntryForm';

// Fill in the [bracketed] parts before publishing. See README, "Before you go live".
const OPERATOR = '[Operator name]';
const CONTACT = '[Contact email]';
const UPDATED = '[Date this policy takes effect]';

export function Privacy() {
  return (
    <div className="page narrow prose">
      <BackBar title="Privacy" />
      <h2>Privacy Policy</h2>
      <p className="subtle">Last updated: {UPDATED}</p>
      <p>Kimchi Rating is run by {OPERATOR}. This page explains, in plain words, what the app stores and who can see it.</p>

      <h3>Without an account</h3>
      <p>Your diary is saved only in this browser on this device (browser storage called IndexedDB). It is not sent to us. Clearing your browser data or using a private window can remove it, so please export a backup from Settings.</p>

      <h3>With a Google account</h3>
      <ul>
        <li>We use Google sign-in through our hosting provider Supabase. We receive your name, email address and Google account ID. We do not receive your Google password.</li>
        <li>Your diary entries are stored in our Supabase database so you can use them on other devices. A copy is also kept on your device so the app works offline. When you sign out, that device copy is removed once everything has gone online.</li>
        <li>Your email address is never shown to other people.</li>
      </ul>

      <h3>What other people can see</h3>
      <ul>
        <li>When you are signed in, everything you save is public. Anyone can see your nickname, the titles you saved, your Kimchi Ratings, your reviews, genres, moods and where you watched.</li>
        <li>Your Kimchi Ratings are included in Community Ranking, and your reviews are shown on each title’s Community page under your nickname.</li>
        <li>Your email address is never shown. Private notes written in older versions of the app are never shown.</li>
        <li>Titles saved without an account stay on your device and are not shared.</li>
        <li>To remove something from public view, delete the title, or delete your account in Settings.</li>
      </ul>

      <h3>Other data</h3>
      <ul>
        <li>Small settings (last content type, country, favourite services) are stored in your browser.</li>
        <li>We do not use advertising or tracking cookies. [If you add analytics, describe it here.]</li>
        <li>Our hosting providers: Netlify (website) and Supabase (sign-in and database). [Add the regions you chose.]</li>
      </ul>

      <h3>Your choices</h3>
      <ul>
        <li>Export your diary at any time from Settings.</li>
        <li>Delete your account from Settings. This deletes your online diary and profile. [State any backup retention period of your hosting plan.]</li>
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
        <li>Please do not post public reviews that are unlawful, hateful, or share other people’s private information. We may remove shared content that breaks these rules.</li>
      </ul>
      <h3>Liability</h3>
      <p>The app is provided “as is”. To the extent the law allows, we are not responsible for lost data; please keep a backup. [Add the governing law and jurisdiction.]</p>
      <h3>Contact</h3>
      <p>{CONTACT}</p>
      <p><Link to="/privacy">Privacy Policy</Link></p>
    </div>
  );
}
