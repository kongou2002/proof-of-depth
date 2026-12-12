//! Shared LiteSVM harness for the devnet build (target/deploy) and the mainnet build (target/deploy-mainnet).
#![allow(dead_code, unused_macros, unused_imports)]

pub use litesvm::LiteSVM;
pub use proof_of_depth as pod;
pub use sha2::{Digest, Sha256};
pub use solana_clock::Clock;
pub use solana_instruction::{AccountMeta, Instruction};
pub use solana_keypair::Keypair;
pub use solana_message::Message;
pub use solana_signer::Signer;
pub use solana_transaction::Transaction;

pub type Addr = solana_address::Address;

macro_rules! tx {
    ($e:ident, $ix:expr, $payer:expr) => {{
        let ix = $ix;
        send(&mut $e.svm, &[ix], $payer, &[])
    }};
}

pub const TOKEN: Addr = Addr::from_str_const("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const SYSTEM: Addr = Addr::from_str_const("11111111111111111111111111111111");

pub struct Env {
    pub svm: LiteSVM,
    pub program: Addr,
    pub mint: Addr,
    pub issuer: Keypair,
    pub provider: Keypair,
    pub evaluator: Keypair,
    pub issuer_ta: Keypair,
    pub provider_ta: Keypair,
}

pub const DEVNET_SO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/target/deploy/proof_of_depth.so");
pub const MAINNET_SO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/target/deploy-mainnet/proof_of_depth.so");
pub const USDC: Addr = Addr::from_str_const("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

/// Raw SPL mint (82 bytes): authority, supply, decimals 6, initialized, no freeze authority.
pub fn mint_data(authority: &Addr) -> Vec<u8> {
    let mut d = vec![1u8, 0, 0, 0];
    d.extend_from_slice(authority.as_ref());
    d.extend_from_slice(&0u64.to_le_bytes());
    d.push(6);
    d.push(1);
    d.extend_from_slice(&[0u8; 36]);
    d
}

pub fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, signers: &[&Keypair]) -> Result<(), String> {
    let mut all: Vec<&Keypair> = vec![payer];
    all.extend_from_slice(signers);
    let msg = Message::new(ixs, Some(&payer.pubkey()));
    let tx = Transaction::new(&all, msg, svm.latest_blockhash());
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?} {:?}", e.err, e.meta.logs))
}

pub fn create_account_ix(svm: &LiteSVM, payer: &Addr, new: &Addr, space: usize, owner: &Addr) -> Instruction {
    let lamports = svm.minimum_balance_for_rent_exemption(space);
    solana_system_interface::instruction::create_account(payer, new, lamports, space as u64, owner)
}

pub fn token_account(svm: &mut LiteSVM, payer: &Keypair, ta: &Keypair, mint: &Addr, owner: &Addr) {
    let mut data = vec![18u8];
    data.extend_from_slice(owner.as_ref());
    let init = Instruction::new_with_bytes(TOKEN, &data, vec![AccountMeta::new(ta.pubkey(), false), AccountMeta::new_readonly(*mint, false)]);
    let ixs = [create_account_ix(svm, &payer.pubkey(), &ta.pubkey(), 165, &TOKEN), init];
    send(svm, &ixs, payer, &[ta]).unwrap();
}

pub fn balance(svm: &LiteSVM, ta: &Addr) -> u64 {
    let a = svm.get_account(ta).unwrap();
    u64::from_le_bytes(a.data[64..72].try_into().unwrap())
}

pub fn now(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

pub fn warp_to(svm: &mut LiteSVM, ts: i64) {
    let mut c = svm.get_sysvar::<Clock>();
    c.unix_timestamp = ts;
    svm.set_sysvar(&c);
    svm.expire_blockhash();
}

/// Devnet build with a fresh 6-decimal mint whose authority is the issuer.
pub fn setup() -> Env {
    setup_with(DEVNET_SO, None)
}

/// Loads `so`; with `mint_at`, the mint is planted at that address (e.g. mainnet USDC) instead of a fresh keypair.
pub fn setup_with(so: &str, mint_at: Option<Addr>) -> Env {
    let mut svm = LiteSVM::new();
    warp_to(&mut svm, 1_797_000_000); // a realistic clock (Dec 2026), so millisecond timestamps are obviously wrong
    let program = Addr::new_unique();
    svm.add_program_from_file(program, so).unwrap_or_else(|e| panic!("load {so}: {e:?} (run `make build` first)"));
    let (issuer, provider, evaluator) = (Keypair::new(), Keypair::new(), Keypair::new());
    for k in [&issuer, &provider, &evaluator] {
        svm.airdrop(&k.pubkey(), 10_000_000_000).unwrap();
    }
    let mint = match mint_at {
        Some(addr) => {
            let data = mint_data(&issuer.pubkey());
            let lamports = svm.minimum_balance_for_rent_exemption(data.len());
            svm.set_account(addr, solana_account::Account { lamports, data, owner: TOKEN, executable: false, rent_epoch: 0 }).unwrap();
            addr
        }
        None => {
            let mint = Keypair::new();
            let mut data = vec![20u8, 6];
            data.extend_from_slice(issuer.pubkey().as_ref());
            data.push(0);
            let init_mint = Instruction::new_with_bytes(TOKEN, &data, vec![AccountMeta::new(mint.pubkey(), false)]);
            let ixs = [create_account_ix(&svm, &issuer.pubkey(), &mint.pubkey(), 82, &TOKEN), init_mint];
            send(&mut svm, &ixs, &issuer, &[&mint]).unwrap();
            mint.pubkey()
        }
    };
    let (issuer_ta, provider_ta) = (Keypair::new(), Keypair::new());
    token_account(&mut svm, &issuer, &issuer_ta, &mint, &issuer.pubkey());
    token_account(&mut svm, &provider, &provider_ta, &mint, &provider.pubkey());
    let mut d = vec![7u8];
    d.extend_from_slice(&1_000_000_000u64.to_le_bytes());
    let mint_to = Instruction::new_with_bytes(
        TOKEN,
        &d,
        vec![AccountMeta::new(mint, false), AccountMeta::new(issuer_ta.pubkey(), false), AccountMeta::new_readonly(issuer.pubkey(), true)],
    );
    send(&mut svm, &[mint_to], &issuer, &[]).unwrap();
    Env { svm, program, mint, issuer, provider, evaluator, issuer_ta, provider_ta }
}

pub fn pdas(e: &Env, id: u64) -> (Addr, Addr) {
    let (agreement, _) = Addr::find_program_address(&[pod::SEED_AGREEMENT, e.issuer.pubkey().as_ref(), &id.to_le_bytes()], &e.program);
    let (vault, _) = Addr::find_program_address(&[pod::SEED_VAULT, agreement.as_ref()], &e.program);
    (agreement, vault)
}

pub struct Terms {
    pub id: u64,
    pub amount: u64,
    pub start: i64,
    pub end: i64,
    pub deadline: i64,
}

pub fn create_ix(e: &Env, t: &Terms) -> Instruction {
    create_ix_parties(e, t, &e.provider.pubkey(), &e.evaluator.pubkey())
}

pub fn create_ix_parties(e: &Env, t: &Terms, provider: &Addr, evaluator: &Addr) -> Instruction {
    let (agreement, vault) = pdas(e, t.id);
    let terms_hash: [u8; 32] = Sha256::digest(b"{\"pool\":\"demo\",\"sellSize\":1000,\"maxShortfallBps\":150}").into();
    let pool = Addr::new_unique();
    let mut data = vec![pod::IX_CREATE];
    data.extend_from_slice(&t.id.to_le_bytes());
    data.extend_from_slice(provider.as_ref());
    data.extend_from_slice(evaluator.as_ref());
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
            AccountMeta::new_readonly(e.mint, false),
            AccountMeta::new_readonly(SYSTEM, false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    )
}

pub fn settle_ix(e: &Env, id: u64, signer: &Addr, outcome: u8, provider_ta: &Addr) -> Instruction {
    settle_ix_hash(e, id, signer, outcome, provider_ta, [0xEE; 32])
}

pub fn settle_ix_hash(e: &Env, id: u64, signer: &Addr, outcome: u8, provider_ta: &Addr, evidence: [u8; 32]) -> Instruction {
    let (agreement, vault) = pdas(e, id);
    let mut data = vec![pod::IX_SETTLE, outcome];
    data.extend_from_slice(&evidence);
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

pub fn expire_ix(e: &Env, id: u64, caller: &Addr) -> Instruction {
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

pub fn terms(e: &Env, id: u64) -> Terms {
    let t0 = now(&e.svm);
    Terms { id, amount: 250_000_000, start: t0, end: t0 + 3600, deadline: t0 + 7200 }
}

pub fn agreement_byte(e: &Env, id: u64, off: usize) -> u8 {
    e.svm.get_account(&pdas(e, id).0).unwrap().data[off]
}

pub fn expect_err(r: Result<(), String>, code: u32) {
    let err = r.expect_err("expected failure");
    assert!(err.contains(&format!("Custom({code})")), "expected Custom({code}), got {err}");
}


/// Sends one instruction and returns the program logs, or the error string.
pub fn logs(svm: &mut LiteSVM, ix: Instruction, payer: &Keypair) -> Result<Vec<String>, String> {
    let msg = Message::new(&[ix], Some(&payer.pubkey()));
    let tx = Transaction::new(&[payer], msg, svm.latest_blockhash());
    svm.send_transaction(tx).map(|m| m.logs).map_err(|e| format!("{:?} {:?}", e.err, e.meta.logs))
}

pub fn version_ix(e: &Env) -> Instruction {
    Instruction::new_with_bytes(e.program, &[pod::IX_VERSION], vec![])
}
