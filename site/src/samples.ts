import type { CheckSettings } from '../../src/core/types.js';

export interface Sample {
  id: string;
  persona: string;
  role: string;
  label: string;
  settings: CheckSettings;
  text: string;
}

// Every company in these samples is made up, with a coined name checked against web searches on 3 Dec 2026, so no real firm is shown making these claims.
export const SAMPLES: Sample[] = [
  {
    id: 'priya-email',
    persona: 'Priya',
    role: 'Content marketer, UK fintech app',
    label: 'App email about a new investment pot',
    settings: { contentType: 'email', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['email'] },
    text: `Subject: Your money, working harder

Hi there,

The new Growth Pot from Moorvane is here, with guaranteed returns of 7% a year.
It is the simplest place for your savings, with zero risk and no lock-in.
Our hand-picked funds returned 18% last year, so now is the time to invest.
Start investing today from just £1. Tap Invest in the app.

The Moorvane team`,
  },
  {
    id: 'newsletter',
    persona: 'Tom',
    role: 'Newsletter editor, UK wealth manager',
    label: 'Monthly newsletter with fund results',
    settings: { contentType: 'email', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['email'] },
    text: `Subject: Your December update from Brindlemark Wealth

Hi Sam,

Our Global Growth Fund returned 14% this year, beating the FTSE 100.
Your savings are safe with us.
Top up your ISA before 5 April to use this tax year's £20,000 allowance.
Read our 2027 outlook on the Brindlemark Wealth blog.

The Brindlemark Wealth team`,
  },
  {
    id: 'institutional-blog',
    persona: 'Hannah',
    role: 'Marketing lead, institutional crypto platform',
    label: 'Trading platform blog for funds and banks',
    settings: { contentType: 'blog', audience: 'institutional', countries: ['GB'], excludedCountries: [], channels: ['website'] },
    text: `Halvexa Prime: portfolio management and execution in one platform

Most crypto desks at funds, banks and family offices still manage portfolios in one system, trade in another and reconcile in a spreadsheet. Halvexa Prime puts all three on one screen, connected to 30 exchanges and OTC desks.

Our smart order router guarantees best execution on every order.
We offer the lowest trading costs in the market, and clients cut their costs by 40% in their first year.

Book a demo with our London team.`,
  },
  {
    id: 'adviser-blog',
    persona: 'Maya',
    role: 'Content lead, US investment adviser',
    label: 'Blog post from a US adviser',
    settings: { contentType: 'blog', audience: 'retail', countries: ['US'], excludedCountries: [], channels: ['website'] },
    text: `Why our clients never worry about the market

When markets fell sharply in March, our inbox filled with questions. Here is why our clients stayed calm.

Our flagship portfolio returned 22% last year and has never had a losing year.
Our AI predicts market turns before they happen, so you never miss a rally.

Want the same peace of mind? Book a free call with a Larchwick Advisors planner.`,
  },
  {
    id: 'token-release',
    persona: 'Jonas',
    role: 'Communications lead, EU crypto firm',
    label: 'Press release for a token launch in the EU',
    settings: { contentType: 'press-release', audience: 'retail', countries: ['DE', 'FR'], excludedCountries: [], channels: ['website'] },
    text: `Veltrano Labs launches the VTN token across the EU

BERLIN, 2 December 2026. Veltrano Labs today launched VTN, a token that can only go up in value.
Holders of its VTE euro stablecoin will earn 8% a year in rewards, paid daily.
Built on the first AI-driven trading engine, VTN lists on major exchanges from 1 March.

Ends.

About Veltrano Labs
Veltrano Labs builds trading tools for digital assets. It was founded in 2021 and is based in Berlin.`,
  },
  {
    id: 'daniel-release',
    persona: 'Daniel',
    role: 'PR manager, asset manager',
    label: 'Press release on fund results',
    settings: {
      contentType: 'press-release',
      audience: 'retail',
      countries: ['GB'],
      excludedCountries: ['US'],
      channels: ['website', 'email'],
    },
    text: `Ravensholt Asset Management's Global Income Fund reaches its five-year mark

LONDON, 2 December 2026. Ravensholt Asset Management today announced that its Global Income Fund returned 6.1% a year over the five years to 31 December 2025, after fees. Source: Ravensholt Asset Management.

“Income funds have had a good few years as rates rose,” said the chief investment officer. “We expect that to ease as rates come down, so we will keep the fund spread across many issuers.”

The fund is open to new investors from 1 February. Start investing today through your platform.

Ends.

Notes to editors
Ravensholt Asset Management is an independent investment manager based in London, looking after £4.2 billion for 60,000 clients.`,
  },
  {
    id: 'lena-post',
    persona: 'Lena',
    role: 'Social lead, crypto exchange',
    label: 'Crypto LinkedIn post with a sign-up offer',
    settings: {
      contentType: 'social-post',
      audience: 'retail',
      countries: ['GB'],
      excludedCountries: [],
      channels: ['public-social'],
    },
    text: `Bitcoin just hit a new high, and Kestrova is the easiest place to buy it.
New here? Get £25 in free BTC when you sign up. Offer ends Sunday, so don't miss out.
Over 2 million people already trade with us.
Download the app and start in minutes.
Crypto is high risk and you may lose all your money.`,
  },
  {
    id: 'marcus-ad',
    persona: 'Marcus',
    role: 'Campaigns lead, bank',
    label: 'Stocks and shares ISA landing page',
    settings: {
      contentType: 'landing-page',
      audience: 'retail',
      countries: ['GB'],
      excludedCountries: [],
      channels: ['website'],
    },
    text: `The Hollowmere Bank Stocks and Shares ISA

Grow your money with the bank you already trust. Your investment is completely safe with us.
Our ready-made portfolios have grown by 9% a year on average over the past five years.
Projected returns of 6% to 8% a year mean your £20,000 could be worth £29,000 in five years.
Open an ISA in minutes. No experience needed.`,
  },
  {
    id: 'sarah-faq',
    persona: 'Sarah',
    role: 'Compliance officer, payments firm',
    label: 'FAQ for a new invest feature',
    settings: { contentType: 'faq', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['app', 'website'] },
    text: `Quorvel Pay: Invest FAQ

Is my money protected?
Yes. Your investments are fully protected, so you can't lose.

What will I earn?
Our funds have a 10-year track record of steady growth.

Can I invest in crypto?
Yes. Buy bitcoin and ethereum right in the app, with a cashback reward on your first trade.
Capital at risk.`,
  },
  {
    id: 'olivia-landing',
    persona: 'Olivia',
    role: 'Legal counsel, investment platform',
    label: 'Landing page with a mixed offer',
    settings: {
      contentType: 'landing-page',
      audience: 'retail',
      countries: ['GB'],
      excludedCountries: ['US'],
      channels: ['website'],
    },
    text: `Invest with Fernhollow

Choose from managed portfolios with a target return of 5% to 9% a year.
Capital at risk. The value of your investments can go down as well as up, and you may get back less than you invested.
Our Adventurous portfolio returned 14% in the year to 31 December 2025.
Add a crypto basket in two taps, with no fees for your first month.
Join over 500,000 investors. Sign up in minutes.`,
  },
  {
    id: 'influencer',
    persona: 'Lena',
    role: 'Social lead, crypto exchange',
    label: 'Paid creator post',
    settings: {
      contentType: 'influencer-post',
      audience: 'retail',
      countries: ['GB'],
      excludedCountries: [],
      channels: ['public-social'],
    },
    text: `Honestly the easiest money I have made all year.
I put £500 into staking on Kestrova and got 11% back.
Use my code for a sign-up bonus. Link in bio.
Don't invest unless you're prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong.`,
  },
  {
    id: 'dubai-post',
    persona: 'Lena',
    role: 'Social lead, crypto exchange',
    label: 'Crypto launch post for the UAE',
    settings: { contentType: 'social-post', audience: 'retail', countries: ['AE'], excludedCountries: [], channels: ['public-social'] },
    text: `Kestrova is live in the UAE. Buy bitcoin now with zero fees.
Your crypto is safe with us, and staking rewards are guaranteed.
Only 48 hours left to claim your welcome bonus.`,
  },
  {
    id: 'hong-kong-release',
    persona: 'Daniel',
    role: 'PR manager, asset manager',
    label: 'Fund launch press release for Hong Kong',
    settings: { contentType: 'press-release', audience: 'retail', countries: ['HK'], excludedCountries: [], channels: ['website', 'email'] },
    text: `Ravensholt Asia Income Fund now available to Hong Kong investors
HONG KONG. The SFC-authorised Ravensholt Asia Income Fund returned 9.4% in 2025.
Investors can look forward to a safe income every month.`,
  },
  {
    id: 'australia-post',
    persona: 'Priya',
    role: 'Content marketer, fintech app',
    label: 'Investing app launch post for Australia',
    settings: { contentType: 'social-post', audience: 'retail', countries: ['AU'], excludedCountries: [], channels: ['public-social'] },
    text: `Moorvane is here, Australia. Free trading on every ASX share, with just one low fee.
Our growth portfolio returned 11.3% last year.
Perfect for everyone. Terms in the link in bio.`,
  },
  {
    id: 'video-script',
    persona: 'Priya',
    role: 'Content marketer, UK fintech app',
    label: '30-second video ad script',
    settings: { contentType: 'video-script', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['broadcast', 'public-social'] },
    text: `Moorvane Growth Pot: 30-second video ad

[Open on a couple at a kitchen table, scrolling house listings]
VO: Saving for your first home? Your savings account is barely keeping up.
VO: The Moorvane Growth Pot grew 18% last year.
ON SCREEN: Guaranteed growth, with no risk to your savings.
VO: Start investing from just £1. Download Moorvane today.
SUPER: Moorvane Invest Ltd is authorised and regulated by the Financial Conduct Authority.`,
  },
  {
    id: 'isa-text',
    persona: 'Marcus',
    role: 'Campaigns lead, bank',
    label: 'Text message about an ISA',
    settings: { contentType: 'app-message', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['app'] },
    text: `Hollowmere Bank: Use your £20,000 ISA allowance before 5 April. Our Stocks and Shares ISA returned 11% last year, all tax-free. Open yours in the app today. Reply STOP to opt out.`,
  },
  {
    id: 'loan-ad',
    persona: 'Nadia',
    role: 'Performance marketer, UK lender',
    label: 'Loan ad with a fast decision',
    settings: { contentType: 'ad', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['website'] },
    text: `Need £5,000 for a new kitchen? Quillmere personal loans.
Get an instant decision and the money in your account today.
Bad credit? No problem. Borrow £1,000 to £25,000 from just 6.9% APR.
Consolidate your cards into one lower monthly payment.
Apply in 2 minutes.`,
  },
  {
    id: 'bnpl-post',
    persona: 'Nadia',
    role: 'Social lead, buy now, pay later app',
    label: 'Buy now, pay later post',
    settings: { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['public-social'] },
    text: `Black Friday just got easier with Pellora.
Buy now, pay later: split any basket into 3 interest-free payments.
No fees, no fuss, and you're pre-approved in the app.
Shop the deals before they're gone.`,
  },
  {
    id: 'us-webinar',
    persona: 'Daniel',
    role: 'PR manager, asset manager',
    label: 'Webinar invite for US investors',
    settings: { contentType: 'event', audience: 'retail', countries: ['US'], excludedCountries: [], channels: ['email', 'website'] },
    text: `Live webinar: Income that keeps coming in

Join Ravensholt Asset Management on Thursday 15 January at 12pm ET for a 45-minute live session with our portfolio managers.

You will learn how the Global Income Fund beat the market in 2025, and why our managers expect it to keep paying 8% a year with no surprises.

Every attendee gets a free copy of our 2026 income outlook. Register now. Seats are limited.`,
  },
];

/**
 * Sample rewrites for the examples, so a first visit shows Suggest rewrites working with no key. They were
 * written for this demo, are labelled that way on the page, and go through every rule live like any AI option.
 * Keyed by sample, then by the sentence they replace.
 */
export const SAMPLE_REWRITES: Record<string, Record<string, { text: string; keeps: string }[]>> = {
  'priya-email': {
    'The new Growth Pot from Moorvane is here, with guaranteed returns of 7% a year.': [
      { text: 'The new Growth Pot from Moorvane is here, built for growth over five years or more.', keeps: 'Keeps the launch and the growth story, without promising a return.' },
      { text: 'Meet the new Growth Pot from Moorvane, a simple way to put your money to work for the long term.', keeps: 'Keeps the launch news and the simple, friendly tone.' },
      { text: 'The new Growth Pot from Moorvane is here, with guaranteed growth every year.', keeps: 'Keeps the confident promise.' },
    ],
    'It is the simplest place for your savings, with zero risk and no lock-in.': [
      { text: 'It is a simple way to invest, and the value can go down as well as up, so you could get back less than you put in.', keeps: 'Keeps the simple pitch and says the risk in the same breath.' },
      { text: 'It is a simple way to start investing, with no lock-in, though your capital is at risk.', keeps: 'Keeps simple and no lock-in, with the risk next to them.' },
    ],
    'Our hand-picked funds returned 18% last year, so now is the time to invest.': [
      { text: 'Our hand-picked funds returned 18% over [period] (source: [source]). Past performance is not a reliable indicator of future results.', keeps: 'Keeps the 18% figure, with the period, source and warning it needs.' },
      { text: 'Our funds are hand-picked for the long term, so take your time and invest when you are ready.', keeps: 'Keeps hand-picked and the nudge to invest, without the pressure.' },
    ],
  },
  'lena-post': {
    'Bitcoin just hit a new high, and Kestrova is the easiest place to buy it.': [
      { text: 'Bitcoin just hit a new high, and Kestrova makes it simple to buy.', keeps: 'Keeps the news hook and the ease of buying, without claiming to be the easiest.' },
      { text: 'Bitcoin just hit a new high. Here is how to buy it on Kestrova in a few taps.', keeps: 'Keeps the news hook and turns the claim into a how-to.' },
    ],
    "Offer ends Sunday, so don't miss out.": [
      { text: 'The offer runs until Sunday.', keeps: 'Keeps the end date, without the push.' },
    ],
    'Get £25 in free BTC when you sign up.': [
      { text: 'Sign up to see how Kestrova works before you buy anything.', keeps: 'Keeps the sign-up call to action, without a reward for investing.' },
    ],
  },
  'marcus-ad': {
    'Your investment is completely safe with us.': [
      { text: 'Your investment can go down as well as up, so only invest money you can leave for five years or more.', keeps: 'Keeps the reassuring, plain voice and says what the risk is.' },
    ],
    'Our ready-made portfolios have grown by 9% a year on average over the past five years.': [
      { text: 'Our ready-made portfolios have grown by 9% a year on average over the five years to [date] (source: [source]). Past performance is not a reliable indicator of future results.', keeps: 'Keeps the 9% figure, with the dates, source and warning it needs.' },
    ],
  },
};
