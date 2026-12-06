---
title: "Keep a Little Latency"
description: "The 1989 solar storm, Y2K, and quantum headlines about Bitcoin ran ahead of the clock. The flaws were real. Systems held because engineers could work slowly."
pubDate: 2026-12-06
category: insights
locale: en
articleSlug: "deliberate-latency"
tags: ["Bitcoin", "Y2K", "Quantum computing", "Latency"]
draft: false
---

News now races in milliseconds, and the orders are already in the hands of algorithms. Speed itself is turning into a systemic weakness.

In the spring of 1989 I was a child, and the television at home was still black and white. The evening news said sunspots were about to erupt. It was the first time I thought the world might not hold.

On March 13 of that year, the lights really did go out on the other side of the planet. [Hydro-Québec later recorded the blackout as the work of a solar storm](https://www.hydroquebec.com/learning/notions-de-base/tempete-mars-1989.html): the provincial grid collapsed in less than a minute, and the dark lasted more than nine hours. The lights came back. The utility spent years retuning its protections, adding real-time alerts, and changing the habit of switching at full load while a storm was already on the lines. A child remembered the apocalypse. The system remembered a fault that could be repaired.

## The year really did overflow

At the end of 1999 the millennium bug filled the papers. Early programs stored the year in two digits. When the clock jumped from 99 to 00, a machine could read 2000 as 1900. The pictures that came with that line of code were complete: planes out of control, bank balances wiped, power grids down, society stopped. Some people stockpiled cans and cash. Some cancelled New Year's flights.

On January 1, 2000, the sun came up. The alarm had not been invented from nothing. [The U.S. Senate's after-action report](https://www.govinfo.gov/content/pkg/GOVPUB-Y1_3-PURL-LPS90964/pdf/GOVPUB-Y1_3-PURL-LPS90964.pdf) says the Commerce Department estimated that the U.S. government and businesses spent about $100 billion on the problem. No global total was ever accepted by everyone who had done the work. Small failures did happen. [A Guardian reconstruction twenty-five years later](https://www.theguardian.com/technology/2024/dec/28/all-people-could-do-was-hope-the-nerds-would-fix-it-the-global-panic-over-the-millennium-bug-25-years-on) lists some of them: about 10,000 HSBC card machines in Britain stopped for several days, and monitoring equipment at a Japanese nuclear plant shut briefly, with no risk to the public. The predicted standstill did not arrive.

The bug became a crisis many younger people have never heard of because another job was going on outside the lights. People inventoried systems, scanned for two-digit years, expanded dates to four digits or added windowing logic, then aligned the changes along entire supply chains. It was dull, checkable, and untelevised. Panic turned the volume up. The patches are why cash machines were still dispensing money when the bells rang.

## The wick inside three minutes

On April 23, 2013, the chain was already visible. Hackers took over the Associated Press Twitter account and posted a false report that explosions at the White House had injured the president. [Reuters timed it](https://www.reuters.com/article/net-us-usa-whitehouse-ap-idUSBRE93M12Y20130423/): within about three minutes of the tweet, U.S. markets were falling almost across the board. [The Guardian recorded a 143-point drop in the Dow](https://www.theguardian.com/business/2013/apr/23/ap-tweet-hack-wall-street-freefall), reversed within minutes. The AP later wrote that computers did most of the selling, [about $134 billion of stock changing hands on autopilot](https://apnews.com/general-news-74e468b019274c4f9f7ef8353b695792). The correction came quickly. Accounts that could not cancel in time stayed at the bottom of the wick.

Crypto markets compress the same chain. An unverified flash is scraped, rewritten, and pushed; a bot listening for keywords fires a sell; liquidity disappears; the chart leaves a needle. After the source recants, the price can climb back. A position that was liquidated automatically cannot. I mean this as a structure, not as an unverified scoop about one particular afternoon. When response time is squeezed into milliseconds, verification and slack are the first things pushed out.

## The progress bar outside the exclamation mark

The same script is now pinned to Bitcoin. The headline usually reads: quantum computers will break elliptic-curve signatures, and bitcoin is going to zero.

The signature risk is real. Bitcoin has long used the Elliptic Curve Digital Signature Algorithm (ECDSA) on the secp256k1 curve. Since the Taproot upgrade in 2021 it has also accepted Schnorr signatures on the same curve. A large enough fault-tolerant quantum computer running Shor's algorithm could, in theory, recover a private key from a public key. SHA-256, which secures mining, is a different problem. A threat to signatures is not the same claim as "proof of work fails tomorrow."

On March 30, 2026, Ryan Babbush and colleagues at Google Quantum AI published a resource estimate, [*Securing Elliptic Curve Cryptocurrencies against Quantum Vulnerabilities*](https://quantumai.google/static/site-assets/downloads/cryptocurrency-whitepaper.pdf). The paper describes circuit size, not a machine that has been built. Breaking the discrete logarithm on this 256-bit curve, it says, can fit into Shor's algorithm at no more than about 1,200 logical qubits and 90 million Toffoli gates, or no more than about 1,450 logical qubits and 70 million Toffoli gates. Under the superconducting architecture and physical error rate of about one in a thousand that they assume, that corresponds to fewer than 500,000 physical qubits and a wall-clock time measured in minutes. The paper is explicit that this is not today's laboratory equipment, and it urges the communities involved to start migrating to post-quantum cryptography. A smaller estimate and "this can be broken tomorrow" are not the same sentence.

The progress bar sits on the engineering side. In August 2024 the U.S. National Institute of Standards and Technology (NIST) published the first post-quantum standards, FIPS 203, 204, and 205, and told organizations to begin changing algorithms. [The announcement](https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards) describes the start of a migration, not a cutover tonight. On the Bitcoin side, [the MIT Digital Currency Initiative has written the path as a multi-year roadmap](https://www.dci.mit.edu/posts/bitcoin-and-quantum-computing-a-roadmap): design a quantum-resistant output type, land it in a soft fork, move the coins that still have owners, and then deal with old coins whose public keys are already exposed and whose owners may never come back to move them. Coins that have already been spent are exposed sooner than coins still hidden behind an address hash. The coins nobody returns to move are the slowest part of the job.

This is the work of auditing old code. It takes time, and it can survive being argued over in public. It does not require you to hand a position to a liquidation engine because of an unverified flash.

## Latency you keep for yourself

Machines are good at millisecond reflexes. If people treat speed as the only virtue, they hand verification over to the headline.

Dullness, in this sense, is not numbness, and it is not a pretence that elliptic curves have no mathematical expiry. It is latency you keep on purpose. When a flash fills the feed, wait for a second source. When a wick prints, separate the fact from the bot. When someone says a new technology will overturn everything tomorrow, look at where the standard, the draft, and the soft fork actually are.

Bitcoin has become easier for more people to hold because the assumptions it stands on are still intact: a fixed supply, validation that does not ask permission, and a ledger that does not rest on one institution's promise. It is still not held by everyone, often because the panic in front of them is louder than the ledger's progress bar. That is my judgment, not a price forecast.

In the short run, artificial intelligence has pulled away some of the attention and some of the money. Over a longer stretch, an economy in which more orders are placed by programs and more balances are held by machines has a greater need for a ledger that is hard to rewrite and does not depend on the other side's character. I wrote about the other face of that question in [The Financial Order of the AI Era](/article/financial-order-of-the-ai-era/): if a machine is going to store a surplus it still wants recognized in ten years, the security budget eventually has to land on a chain that anyone can verify. Quantum migration is the repair that chain has to finish slowly. It resembles Quebec retuning its protections after the blackout, and it resembles programmers in 1999 changing the year one digit at a time.

When everyone is trying to jump the start, being half a beat late is unfashionable. It only keeps you on the side of the feed that is still there when the correction arrives.
