//! LiteSVM tests for the proof-of-depth escrow: PASS releases to the provider, FAIL refunds the issuer, settlement is
//! one-shot, only the named evaluator can settle and only after the window, expiry refunds after the deadline, and
//! token accounts are checked.

use litesvm::LiteSVM;
use proof_of_depth as pod;
use sha2::{Digest, Sha256};
use solana_clock::Clock;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;

type Addr = solana_address::Address;

macro_rules! tx {
    ($e:ident, $ix:expr, $payer:expr) => {{
        let ix = $ix;
        send(&mut $e.svm, &[ix], $payer, &[])
    }};
}

const TOKEN: Addr = Addr::from_str_const("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const SYSTEM: Addr = Addr::from_str_const("11111111111111111111111111111111");

struct Env {
    svm: LiteSVM,
    program: Addr,
    mint: Keypair,
    issuer: Keypair,
    provider: Keypair,
    evaluator: Keypair,
    issuer_ta: Keypair,
    provider_ta: Keypair,
}

fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, signers: &[&Keypair]) -> Result<(), String> {
    let mut all: Vec<&Keypair> = vec![payer];
    all.extend_from_slice(signers);
    let msg = Message::new(ixs, Some(&payer.pubkey()));
    let tx = Transaction::new(&all, msg, svm.latest_blockhash());
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?} {:?}", e.err, e.meta.logs))
}

fn create_account_ix(svm: &LiteSVM, payer: &Addr, new: &Addr, space: usize, owner: &Addr) -> Instruction {
    let lamports = svm.minimum_balance_for_rent_exemption(space);
    solana_system_interface::instruction::create_account(payer, new, lamports, space as u64, owner)
}

fn token_account(svm: &mut LiteSVM, payer: &Keypair, ta: &Keypair, mint: &Addr, owner: &Addr) {
    let mut data = vec![18u8];
    data.extend_from_slice(owner.as_ref());
    let init = Instruction::new_with_bytes(TOKEN, &data, vec![AccountMeta::new(ta.pubkey(), false), AccountMeta::new_readonly(*mint, false)]);
    let ixs = [create_account_ix(svm, &payer.pubkey(), &ta.pubkey(), 165, &TOKEN), init];
    send(svm, &ixs, payer, &[ta]).unwrap();
}

fn balance(svm: &LiteSVM, ta: &Addr) -> u64 {
    let a = svm.get_account(ta).unwrap();
    u64::from_le_bytes(a.data[64..72].try_into().unwrap())
}

fn now(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

fn warp_to(svm: &mut LiteSVM, ts: i64) {
    let mut c = svm.get_sysvar::<Clock>();
    c.unix_timestamp = ts;
    svm.set_sysvar(&c);
    svm.expire_blockhash();
}

fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let program = Addr::new_unique();
    svm.add_program_from_file(program, concat!(env!("CARGO_MANIFEST_DIR"), "/target/deploy/proof_of_depth.so")).unwrap();
    let (mint, issuer, provider, evaluator) = (Keypair::new(), Keypair::new(), Keypair::new(), Keypair::new());
    for k in [&issuer, &provider, &evaluator] {
        svm.airdrop(&k.pubkey(), 10_000_000_000).unwrap();
    }
    // test USDC: 6 decimals, issuer is the mint authority
    let mut data = vec![20u8, 6];
    data.extend_from_slice(issuer.pubkey().as_ref());
    data.push(0);
    let init_mint = Instruction::new_with_bytes(TOKEN, &data, vec![AccountMeta::new(mint.pubkey(), false)]);
    let ixs = [create_account_ix(&svm, &issuer.pubkey(), &mint.pubkey(), 82, &TOKEN), init_mint];
    send(&mut svm, &ixs, &issuer, &[&mint]).unwrap();
    let (issuer_ta, provider_ta) = (Keypair::new(), Keypair::new());
    token_account(&mut svm, &issuer, &issuer_ta, &mint.pubkey(), &issuer.pubkey());
    token_account(&mut svm, &provider, &provider_ta, &mint.pubkey(), &provider.pubkey());
    let mut d = vec![7u8];
    d.extend_from_slice(&1_000_000_000u64.to_le_bytes());
    let mint_to = Instruction::new_with_bytes(
        TOKEN,
        &d,
        vec![AccountMeta::new(mint.pubkey(), false), AccountMeta::new(issuer_ta.pubkey(), false), AccountMeta::new_readonly(issuer.pubkey(), true)],
    );
    send(&mut svm, &[mint_to], &issuer, &[]).unwrap();
    Env { svm, program, mint, issuer, provider, evaluator, issuer_ta, provider_ta }
}

fn pdas(e: &Env, id: u64) -> (Addr, Addr) {
    let (agreement, _) = Addr::find_program_address(&[pod::SEED_AGREEMENT, e.issuer.pubkey().as_ref(), &id.to_le_bytes()], &e.program);
    let (vault, _) = Addr::find_program_address(&[pod::SEED_VAULT, agreement.as_ref()], &e.program);
    (agreement, vault)
}

struct Terms {
    id: u64,
    amount: u64,
    start: i64,
    end: i64,
    deadline: i64,
}

fn create_ix(e: &Env, t: &Terms) -> Instruction {
    let (agreement, vault) = pdas(e, t.id);
    let terms_hash: [u8; 32] = Sha256::digest(b"{\"pool\":\"demo\",\"sellSize\":1000,\"maxShortfallBps\":150}").into();
    let pool = Addr::new_unique();
    let mut data = vec![pod::IX_CREATE];
    data.extend_from_slice(&t.id.to_le_bytes());
    data.extend_from_slice(e.provider.pubkey().as_ref());
    data.extend_from_slice(e.evaluator.pubkey().as_ref());
    data.extend_from_slice(pool.as_ref());
    data.extend_from_slice(&terms_hash);
    data.extend_from_slice(&t.amount.to_le_bytes());
    data.extend_from_slice(&t.start.to_le_bytes());
    data.extend_from_slice(&t.end.to_le_bytes());
    data.extend_from_slice(&t.deadline.to_le_bytes());
    Instruction::new_with_bytes(
        e.program,
        &data,
        vec![
            AccountMeta::new(e.issuer.pubkey(), true),
            AccountMeta::new(agreement, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(e.issuer_ta.pubkey(), false),
            AccountMeta::new_readonly(e.mint.pubkey(), false),
            AccountMeta::new_readonly(SYSTEM, false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    )
}

fn settle_ix(e: &Env, id: u64, signer: &Addr, outcome: u8, provider_ta: &Addr) -> Instruction {
    let (agreement, vault) = pdas(e, id);
    let mut data = vec![pod::IX_SETTLE, outcome];
    data.extend_from_slice(&[0xEE; 32]);
    Instruction::new_with_bytes(
        e.program,
        &data,
        vec![
            AccountMeta::new_readonly(*signer, true),
            AccountMeta::new(agreement, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(*provider_ta, false),
            AccountMeta::new(e.issuer_ta.pubkey(), false),
            AccountMeta::new(e.issuer.pubkey(), false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    )
}

fn expire_ix(e: &Env, id: u64, caller: &Addr) -> Instruction {
    let (agreement, vault) = pdas(e, id);
    Instruction::new_with_bytes(
        e.program,
        &[pod::IX_EXPIRE],
        vec![
            AccountMeta::new_readonly(*caller, true),
            AccountMeta::new(agreement, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(e.issuer_ta.pubkey(), false),
            AccountMeta::new(e.issuer.pubkey(), false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    )
}

fn terms(e: &Env, id: u64) -> Terms {
    let t0 = now(&e.svm);
    Terms { id, amount: 250_000_000, start: t0, end: t0 + 3600, deadline: t0 + 7200 }
}

fn agreement_byte(e: &Env, id: u64, off: usize) -> u8 {
    e.svm.get_account(&pdas(e, id).0).unwrap().data[off]
}

fn expect_err(r: Result<(), String>, code: u32) {
    let err = r.expect_err("expected failure");
    assert!(err.contains(&format!("Custom({code})")), "expected Custom({code}), got {err}");
}

#[test]
fn pass_releases_payment_to_provider_once() {
    let mut e = setup();
    let t = terms(&e, 1);
    let issuer = e.issuer.insecure_clone();
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    assert_eq!(balance(&e.svm, &pdas(&e, 1).1), 250_000_000);
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 750_000_000);

    let ev = e.evaluator.insecure_clone();
    // too early: the measurement window is still open
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev), pod::error::WINDOW_OPEN);

    warp_to(&mut e.svm, t.end + 60);
    // a stranger cannot settle
    let stranger = Keypair::new();
    e.svm.airdrop(&stranger.pubkey(), 1_000_000_000).unwrap();
    expect_err(tx!(e, settle_ix(&e, 1, &stranger.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &stranger), pod::error::WRONG_EVALUATOR);
    // paying into an account the provider does not own is refused
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.issuer_ta.pubkey()), &ev), pod::error::WRONG_TOKEN_ACCOUNT);

    tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev).unwrap();
    assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 250_000_000);
    assert!(e.svm.get_account(&pdas(&e, 1).1).map(|a| a.lamports == 0).unwrap_or(true), "vault closed");
    assert_eq!(agreement_byte(&e, 1, pod::agreement::STATE), pod::STATE_RELEASED);
    assert_eq!(agreement_byte(&e, 1, pod::agreement::OUTCOME), pod::OUTCOME_PASS);
    assert_eq!(e.svm.get_account(&pdas(&e, 1).0).unwrap().data[pod::agreement::EVIDENCE_HASH], 0xEE);

    // one-shot
    e.svm.expire_blockhash();
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_FAIL, &e.provider_ta.pubkey()), &ev), pod::error::NOT_FUNDED);
}

#[test]
fn fail_and_inconclusive_refund_the_issuer() {
    for (id, outcome) in [(2u64, pod::OUTCOME_FAIL), (3u64, pod::OUTCOME_INCONCLUSIVE)] {
        let mut e = setup();
        let t = terms(&e, id);
        let issuer = e.issuer.insecure_clone();
        tx!(e, create_ix(&e, &t), &issuer).unwrap();
        warp_to(&mut e.svm, t.end + 1);
        let ev = e.evaluator.insecure_clone();
        tx!(e, settle_ix(&e, id, &ev.pubkey(), outcome, &e.provider_ta.pubkey()), &ev).unwrap();
        assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
        assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 0);
        assert_eq!(agreement_byte(&e, id, pod::agreement::STATE), pod::STATE_REFUNDED);
        assert_eq!(agreement_byte(&e, id, pod::agreement::OUTCOME), outcome);
    }
}

#[test]
fn unsettled_agreement_expires_to_the_issuer() {
    let mut e = setup();
    let t = terms(&e, 4);
    let issuer = e.issuer.insecure_clone();
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    let anyone = Keypair::new();
    e.svm.airdrop(&anyone.pubkey(), 1_000_000_000).unwrap();
    warp_to(&mut e.svm, t.end + 10);
    expect_err(tx!(e, expire_ix(&e, 4, &anyone.pubkey()), &anyone), pod::error::NOT_EXPIRED);
    warp_to(&mut e.svm, t.deadline + 1);
    // the evaluator is now too late
    let ev = e.evaluator.insecure_clone();
    expect_err(tx!(e, settle_ix(&e, 4, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev), pod::error::PAST_DEADLINE);
    tx!(e, expire_ix(&e, 4, &anyone.pubkey()), &anyone).unwrap();
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
    assert_eq!(agreement_byte(&e, 4, pod::agreement::OUTCOME), pod::OUTCOME_EXPIRED);
}

#[test]
fn bad_terms_and_duplicate_ids_are_refused() {
    let mut e = setup();
    let issuer = e.issuer.insecure_clone();
    let mut t = terms(&e, 5);
    t.deadline = t.end; // deadline must be after the window
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    let t = terms(&e, 6);
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    e.svm.expire_blockhash();
    assert!(tx!(e, create_ix(&e, &t), &issuer).is_err(), "same id twice");
}

#[test]
fn faucet_mints_test_usdc_to_anyone() {
    let mut e = setup();
    let (mint, _) = Addr::find_program_address(&[pod::SEED_TEST_MINT], &e.program);
    let (authority, _) = Addr::find_program_address(&[pod::SEED_MINT_AUTHORITY], &e.program);
    let payer = e.provider.insecure_clone();
    let init = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_INIT_FAUCET],
        vec![AccountMeta::new(payer.pubkey(), true), AccountMeta::new(mint, false), AccountMeta::new_readonly(SYSTEM, false), AccountMeta::new_readonly(TOKEN, false)],
    );
    send(&mut e.svm, &[init], &payer, &[]).unwrap();
    let user = Keypair::new();
    e.svm.airdrop(&user.pubkey(), 1_000_000_000).unwrap();
    let ta = Keypair::new();
    token_account(&mut e.svm, &user, &ta, &mint, &user.pubkey());
    let drip = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_FAUCET],
        vec![
            AccountMeta::new_readonly(user.pubkey(), true),
            AccountMeta::new(mint, false),
            AccountMeta::new(ta.pubkey(), false),
            AccountMeta::new_readonly(authority, false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    );
    send(&mut e.svm, &[drip], &user, &[]).unwrap();
    assert_eq!(balance(&e.svm, &ta.pubkey()), pod::FAUCET_AMOUNT);
}
