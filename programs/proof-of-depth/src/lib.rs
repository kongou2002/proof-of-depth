//! proof-of-depth: liquidity SLA escrow.
//!
//! A token team (issuer) escrows a payment for a liquidity provider. The agreement commits to the hash of its
//! measurement terms (pool, sell size, max price impact, coverage, window, sampling rule). After the window, the named
//! evaluator settles it exactly once with an outcome computed from CoinGecko onchain observations and the hash of the
//! evidence report: PASS releases the payment to the provider, FAIL or INCONCLUSIVE refunds the issuer. If nobody
//! settles before the deadline, anyone can refund the issuer.
//!
//! accounts are plain bytes (see `agreement` for the layout); the vault is an SPL token account owned by the
//! agreement PDA.
//!
//! Cluster builds: the default build is the devnet build (any classic SPL mint, plus the test-USDC faucet). Building
//! with `--features mainnet` removes the faucet instructions from the binary and pins the escrow mint to Circle's USDC
//! (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`). There is no admin key: each agreement names its own evaluator.

use pinocchio::{
    cpi::{Seed, Signer},
    error::ProgramError,
    sysvars::{clock::Clock, rent::Rent, Sysvar},
    AccountView, Address, ProgramResult,
};
use pinocchio_system::instructions::{Allocate, Assign, CreateAccount, Transfer as SolTransfer};
use pinocchio_token::instructions::{CloseAccount, InitializeAccount3, Transfer};
#[cfg(not(feature = "mainnet"))]
use pinocchio_token::instructions::{InitializeMint2, MintTo};

pinocchio::entrypoint!(process_instruction);

pub const SYSTEM_PROGRAM: Address = Address::from_str_const("11111111111111111111111111111111");
pub const TOKEN_PROGRAM: Address = Address::from_str_const("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

pub const SEED_AGREEMENT: &[u8] = b"agreement";
pub const SEED_VAULT: &[u8] = b"vault";

pub const IX_CREATE: u8 = 0;
pub const IX_SETTLE: u8 = 1;
pub const IX_EXPIRE: u8 = 2;
pub const IX_VERSION: u8 = 3;
pub const IX_INIT_FAUCET: u8 = 4;
pub const IX_FAUCET: u8 = 5;

/// Cluster this binary was built for; logged by the version instruction and checked by the mainnet deploy script.
#[cfg(feature = "mainnet")]
pub const CLUSTER: &str = "mainnet-beta";
#[cfg(not(feature = "mainnet"))]
pub const CLUSTER: &str = "devnet";

/// Circle's USDC on Solana mainnet. The mainnet build only escrows this mint.
pub const USDC_MAINNET: Address = Address::from_str_const("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

/// Upper bound on how far ahead the settlement deadline may be (guards against millisecond timestamps, which would
/// lock the fee for ~50,000 years).
pub const MAX_DEADLINE_AHEAD_SECS: i64 = 366 * 86_400;
/// The evaluator gets at least this long after the window to settle before anyone can refund the issuer.
pub const MIN_SETTLE_PERIOD_SECS: i64 = 3_600;

/// Devnet test USDC: the mint is a PDA of this program and anyone can mint a fixed amount per call, so judges can try
/// the escrow with nothing but a devnet wallet. It has no value.
pub const SEED_TEST_MINT: &[u8] = b"test-usdc";
pub const SEED_MINT_AUTHORITY: &[u8] = b"mint-authority";
pub const TEST_MINT_DECIMALS: u8 = 6;
pub const FAUCET_AMOUNT: u64 = 1_000 * 1_000_000;

pub const STATE_FUNDED: u8 = 1;
pub const STATE_RELEASED: u8 = 2;
pub const STATE_REFUNDED: u8 = 3;

pub const OUTCOME_NONE: u8 = 0;
pub const OUTCOME_PASS: u8 = 1;
pub const OUTCOME_FAIL: u8 = 2;
pub const OUTCOME_INCONCLUSIVE: u8 = 3;
pub const OUTCOME_EXPIRED: u8 = 4;

pub mod error {
    pub const INVALID_PDA: u32 = 1;
    pub const NOT_SIGNER: u32 = 2;
    pub const WRONG_OWNER: u32 = 3;
    pub const BAD_DISCRIMINATOR: u32 = 4;
    pub const ALREADY_INITIALIZED: u32 = 5;
    pub const BAD_TERMS: u32 = 6;
    pub const NOT_FUNDED: u32 = 7;
    pub const WRONG_EVALUATOR: u32 = 8;
    pub const WINDOW_OPEN: u32 = 9;
    pub const PAST_DEADLINE: u32 = 10;
    pub const NOT_EXPIRED: u32 = 11;
    pub const BAD_OUTCOME: u32 = 12;
    pub const WRONG_TOKEN_ACCOUNT: u32 = 13;
    pub const WRONG_VAULT: u32 = 14;
    pub const WRONG_PROGRAM: u32 = 15;
    pub const WRONG_MINT: u32 = 16;
    pub const EMPTY_EVIDENCE: u32 = 17;
}
use error::*;

/// Agreement account layout (little endian).
pub mod agreement {
    pub const DISC: u8 = 0xA6;
    pub const LEN: usize = 304;
    pub const STATE: usize = 1;
    pub const OUTCOME: usize = 2;
    pub const BUMP: usize = 3;
    pub const VAULT_BUMP: usize = 4;
    pub const ID: usize = 8; // u64
    pub const ISSUER: usize = 16;
    pub const PROVIDER: usize = 48;
    pub const EVALUATOR: usize = 80;
    pub const MINT: usize = 112;
    pub const POOL: usize = 144;
    pub const TERMS_HASH: usize = 176;
    pub const EVIDENCE_HASH: usize = 208;
    pub const AMOUNT: usize = 240; // u64
    pub const WINDOW_START: usize = 248; // i64
    pub const WINDOW_END: usize = 256; // i64
    pub const DEADLINE: usize = 264; // i64
    pub const CREATED_AT: usize = 272; // i64
    pub const SETTLED_AT: usize = 280; // i64
    pub const SETTLED_BY: usize = 288; // 8 bytes: first 8 bytes of the settler's address (audit hint)
}

/// SPL token account: mint 0..32, owner 32..64, amount 64..72.
const TOKEN_ACCOUNT_LEN: usize = 165;

#[inline(always)]
fn fail(code: u32) -> ProgramError {
    ProgramError::Custom(code)
}

fn log(msg: &str) {
    #[cfg(target_os = "solana")]
    unsafe {
        pinocchio::syscalls::sol_log_(msg.as_ptr(), msg.len() as u64);
    }
    #[cfg(not(target_os = "solana"))]
    let _ = msg;
}

pub fn process_instruction(program_id: &Address, accounts: &mut [AccountView], data: &[u8]) -> ProgramResult {
    let (&tag, rest) = data.split_first().ok_or(ProgramError::InvalidInstructionData)?;
    match tag {
        IX_CREATE => create(program_id, accounts, rest),
        IX_SETTLE => settle(program_id, accounts, rest),
        IX_EXPIRE => expire(program_id, accounts),
        #[cfg(not(feature = "mainnet"))]
        IX_INIT_FAUCET => init_faucet(program_id, accounts),
        #[cfg(not(feature = "mainnet"))]
        IX_FAUCET => faucet(program_id, accounts),
        IX_VERSION => {
            #[cfg(feature = "mainnet")]
            log(concat!("proof-of-depth v", env!("CARGO_PKG_VERSION"), " cluster=mainnet-beta"));
            #[cfg(not(feature = "mainnet"))]
            log(concat!("proof-of-depth v", env!("CARGO_PKG_VERSION"), " cluster=devnet"));
            Ok(())
        }
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

// ---- helpers ------------------------------------------------------------------------------------

fn account(accounts: &[AccountView], i: usize) -> Result<&AccountView, ProgramError> {
    accounts.get(i).ok_or(ProgramError::NotEnoughAccountKeys)
}

fn require_signer(a: &AccountView) -> ProgramResult {
    if a.is_signer() { Ok(()) } else { Err(fail(NOT_SIGNER)) }
}

fn rd32(d: &[u8], at: usize) -> [u8; 32] {
    d[at..at + 32].try_into().unwrap()
}
fn rd_u64(d: &[u8], at: usize) -> u64 {
    u64::from_le_bytes(d[at..at + 8].try_into().unwrap())
}
fn rd_i64(d: &[u8], at: usize) -> i64 {
    i64::from_le_bytes(d[at..at + 8].try_into().unwrap())
}

/// Creates a PDA owned by `owner`; a pre-funded (griefed) address is topped up, allocated and assigned instead.
fn create_pda(payer: &AccountView, target: &AccountView, space: usize, owner: &Address, signer: &[Signer]) -> ProgramResult {
    if target.lamports() == 0 {
        return CreateAccount::with_minimum_balance(payer, target, space as u64, owner, None)?.invoke_signed(signer);
    }
    if !target.owned_by(&SYSTEM_PROGRAM) || !target.is_data_empty() {
        return Err(fail(ALREADY_INITIALIZED));
    }
    let needed = Rent::get()?.try_minimum_balance(space)?;
    if target.lamports() < needed {
        SolTransfer { from: payer, to: target, lamports: needed - target.lamports() }.invoke()?;
    }
    Allocate { account: target, space: space as u64 }.invoke_signed(signer)?;
    Assign { account: target, owner }.invoke_signed(signer)
}

/// Checks that `ta` is an SPL token account for `mint` owned by `owner`.
fn check_token_account(ta: &AccountView, mint: &[u8; 32], owner: &[u8; 32]) -> ProgramResult {
    if !ta.owned_by(&TOKEN_PROGRAM) {
        return Err(fail(WRONG_TOKEN_ACCOUNT));
    }
    let d = ta.try_borrow()?;
    if d.len() < TOKEN_ACCOUNT_LEN || &d[0..32] != mint || &d[32..64] != owner {
        return Err(fail(WRONG_TOKEN_ACCOUNT));
    }
    Ok(())
}

fn load_agreement(a: &AccountView, program_id: &Address) -> Result<[u8; agreement::LEN], ProgramError> {
    if !a.owned_by(program_id) {
        return Err(fail(WRONG_OWNER));
    }
    let d = a.try_borrow()?;
    if d.len() != agreement::LEN || d[0] != agreement::DISC {
        return Err(fail(BAD_DISCRIMINATOR));
    }
    Ok(d[..].try_into().unwrap())
}

// ---- instructions -------------------------------------------------------------------------------

/// data: id u64 | provider[32] | evaluator[32] | pool[32] | terms_hash[32] | amount u64 | window_start i64 |
///       window_end i64 | deadline i64                                                     (168 bytes)
/// accounts: issuer (s,w), agreement (w), vault (w), issuer_token (w), mint, system_program, token_program
fn create(program_id: &Address, accounts: &mut [AccountView], data: &[u8]) -> ProgramResult {
    if data.len() != 168 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let issuer = account(accounts, 0)?;
    let agreement_acc = account(accounts, 1)?;
    let vault = account(accounts, 2)?;
    let issuer_token = account(accounts, 3)?;
    let mint = account(accounts, 4)?;
    let token_program = account(accounts, 6)?;
    require_signer(issuer)?;
    if token_program.address() != &TOKEN_PROGRAM || !mint.owned_by(&TOKEN_PROGRAM) {
        return Err(fail(WRONG_PROGRAM));
    }
    #[cfg(feature = "mainnet")]
    if mint.address() != &USDC_MAINNET {
        return Err(fail(WRONG_MINT));
    }

    let id = rd_u64(data, 0);
    let amount = rd_u64(data, 136);
    let (window_start, window_end, deadline) = (rd_i64(data, 144), rd_i64(data, 152), rd_i64(data, 160));
    let now = Clock::get()?.unix_timestamp;
    if amount == 0
        || window_end <= window_start
        || window_end <= now
        || deadline.saturating_sub(window_end) < MIN_SETTLE_PERIOD_SECS
        || deadline.saturating_sub(now) > MAX_DEADLINE_AHEAD_SECS
    {
        return Err(fail(BAD_TERMS));
    }
    // a zero provider could never receive a PASS payout; a zero evaluator could never settle
    if data[8..40] == [0u8; 32] || data[40..72] == [0u8; 32] {
        return Err(fail(BAD_TERMS));
    }

    let issuer_key: [u8; 32] = issuer.address().as_ref().try_into().unwrap();
    let mint_key: [u8; 32] = mint.address().as_ref().try_into().unwrap();
    check_token_account(issuer_token, &mint_key, &issuer_key)?;

    let id_bytes = id.to_le_bytes();
    let (pda, bump) = Address::find_program_address(&[SEED_AGREEMENT, &issuer_key, &id_bytes], program_id);
    if agreement_acc.address() != &pda {
        return Err(fail(INVALID_PDA));
    }
    let (vault_pda, vault_bump) = Address::find_program_address(&[SEED_VAULT, pda.as_ref()], program_id);
    if vault.address() != &vault_pda {
        return Err(fail(WRONG_VAULT));
    }

    let bump_seed = [bump];
    let seeds = [Seed::from(SEED_AGREEMENT), Seed::from(&issuer_key), Seed::from(&id_bytes), Seed::from(&bump_seed)];
    create_pda(issuer, agreement_acc, agreement::LEN, program_id, &[Signer::from(&seeds)])?;

    let vault_bump_seed = [vault_bump];
    let vseeds = [Seed::from(SEED_VAULT), Seed::from(pda.as_ref()), Seed::from(&vault_bump_seed)];
    create_pda(issuer, vault, TOKEN_ACCOUNT_LEN, &TOKEN_PROGRAM, &[Signer::from(&vseeds)])?;
    InitializeAccount3::new(vault, mint, &pda).invoke()?;

    Transfer::new(issuer_token, vault, issuer, amount).invoke()?;

    let mut acc = *agreement_acc;
    let mut d = acc.try_borrow_mut()?;
    d[0] = agreement::DISC;
    d[agreement::STATE] = STATE_FUNDED;
    d[agreement::OUTCOME] = OUTCOME_NONE;
    d[agreement::BUMP] = bump;
    d[agreement::VAULT_BUMP] = vault_bump;
    d[agreement::ID..agreement::ID + 8].copy_from_slice(&id_bytes);
    d[agreement::ISSUER..agreement::ISSUER + 32].copy_from_slice(&issuer_key);
    d[agreement::PROVIDER..agreement::PROVIDER + 32].copy_from_slice(&data[8..40]);
    d[agreement::EVALUATOR..agreement::EVALUATOR + 32].copy_from_slice(&data[40..72]);
    d[agreement::MINT..agreement::MINT + 32].copy_from_slice(&mint_key);
    d[agreement::POOL..agreement::POOL + 32].copy_from_slice(&data[72..104]);
    d[agreement::TERMS_HASH..agreement::TERMS_HASH + 32].copy_from_slice(&data[104..136]);
    d[agreement::AMOUNT..agreement::AMOUNT + 8].copy_from_slice(&amount.to_le_bytes());
    d[agreement::WINDOW_START..agreement::WINDOW_START + 8].copy_from_slice(&window_start.to_le_bytes());
    d[agreement::WINDOW_END..agreement::WINDOW_END + 8].copy_from_slice(&window_end.to_le_bytes());
    d[agreement::DEADLINE..agreement::DEADLINE + 8].copy_from_slice(&deadline.to_le_bytes());
    d[agreement::CREATED_AT..agreement::CREATED_AT + 8].copy_from_slice(&now.to_le_bytes());
    log("proof-of-depth: agreement funded");
    Ok(())
}

/// Pays out the vault to `dest_token`, closes the vault (rent to the issuer) and records the result.
#[allow(clippy::too_many_arguments)]
fn payout(
    program_id: &Address,
    agreement_acc: &AccountView,
    vault: &AccountView,
    dest_token: &AccountView,
    issuer: &AccountView,
    a: &[u8; agreement::LEN],
    state: u8,
    outcome: u8,
    evidence_hash: &[u8; 32],
    settler: &AccountView,
    now: i64,
) -> ProgramResult {
    let agreement_key: [u8; 32] = agreement_acc.address().as_ref().try_into().unwrap();
    let vault_bump = [a[agreement::VAULT_BUMP]];
    let (expect_vault, _) = (Address::create_program_address(&[SEED_VAULT, &agreement_key, &vault_bump], program_id), ());
    if expect_vault.map_err(|_| fail(WRONG_VAULT))? != *vault.address() {
        return Err(fail(WRONG_VAULT));
    }
    let issuer_key = rd32(a, agreement::ISSUER);
    if issuer.address().as_ref() != issuer_key {
        return Err(fail(WRONG_OWNER));
    }
    let id_bytes: [u8; 8] = a[agreement::ID..agreement::ID + 8].try_into().unwrap();
    let bump = [a[agreement::BUMP]];
    let seeds = [Seed::from(SEED_AGREEMENT), Seed::from(&issuer_key), Seed::from(&id_bytes), Seed::from(&bump)];
    let signer = [Signer::from(&seeds)];

    let amount = {
        let v = vault.try_borrow()?;
        if v.len() < TOKEN_ACCOUNT_LEN || &v[32..64] != agreement_key {
            return Err(fail(WRONG_VAULT));
        }
        rd_u64(&v, 64)
    };
    if amount > 0 {
        Transfer::new(vault, dest_token, agreement_acc, amount).invoke_signed(&signer)?;
    }
    CloseAccount::new(vault, issuer, agreement_acc).invoke_signed(&signer)?;

    let mut acc = *agreement_acc;
    let mut d = acc.try_borrow_mut()?;
    d[agreement::STATE] = state;
    d[agreement::OUTCOME] = outcome;
    d[agreement::EVIDENCE_HASH..agreement::EVIDENCE_HASH + 32].copy_from_slice(evidence_hash);
    d[agreement::SETTLED_AT..agreement::SETTLED_AT + 8].copy_from_slice(&now.to_le_bytes());
    d[agreement::SETTLED_BY..agreement::SETTLED_BY + 8].copy_from_slice(&settler.address().as_ref()[..8]);
    Ok(())
}

/// data: outcome u8 (1 pass, 2 fail, 3 inconclusive) | evidence_hash[32]
/// accounts: evaluator (s), agreement (w), vault (w), provider_token (w), issuer_token (w), issuer (w), token_program
fn settle(program_id: &Address, accounts: &mut [AccountView], data: &[u8]) -> ProgramResult {
    if data.len() != 33 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let evaluator = account(accounts, 0)?;
    let agreement_acc = account(accounts, 1)?;
    let vault = account(accounts, 2)?;
    let provider_token = account(accounts, 3)?;
    let issuer_token = account(accounts, 4)?;
    let issuer = account(accounts, 5)?;
    let token_program = account(accounts, 6)?;
    require_signer(evaluator)?;
    if token_program.address() != &TOKEN_PROGRAM {
        return Err(fail(WRONG_PROGRAM));
    }
    let a = load_agreement(agreement_acc, program_id)?;
    if a[agreement::STATE] != STATE_FUNDED {
        return Err(fail(NOT_FUNDED));
    }
    if evaluator.address().as_ref() != rd32(&a, agreement::EVALUATOR) {
        return Err(fail(WRONG_EVALUATOR));
    }
    let now = Clock::get()?.unix_timestamp;
    if now < rd_i64(&a, agreement::WINDOW_END) {
        return Err(fail(WINDOW_OPEN));
    }
    if now > rd_i64(&a, agreement::DEADLINE) {
        return Err(fail(PAST_DEADLINE));
    }
    let outcome = data[0];
    let evidence_hash: [u8; 32] = data[1..33].try_into().unwrap();
    // a settlement must commit to some evidence; the all-zero hash is reserved for `expire`
    if evidence_hash == [0u8; 32] {
        return Err(fail(EMPTY_EVIDENCE));
    }
    let mint = rd32(&a, agreement::MINT);
    let (dest, state) = match outcome {
        OUTCOME_PASS => {
            check_token_account(provider_token, &mint, &rd32(&a, agreement::PROVIDER))?;
            (provider_token, STATE_RELEASED)
        }
        OUTCOME_FAIL | OUTCOME_INCONCLUSIVE => {
            check_token_account(issuer_token, &mint, &rd32(&a, agreement::ISSUER))?;
            (issuer_token, STATE_REFUNDED)
        }
        _ => return Err(fail(BAD_OUTCOME)),
    };
    payout(program_id, agreement_acc, vault, dest, issuer, &a, state, outcome, &evidence_hash, evaluator, now)?;
    log(if outcome == OUTCOME_PASS { "proof-of-depth: PASS, released to provider" } else { "proof-of-depth: refunded to issuer" });
    Ok(())
}

/// Anyone may refund the issuer once the settlement deadline has passed without a settlement.
/// accounts: caller (s), agreement (w), vault (w), issuer_token (w), issuer (w), token_program
fn expire(program_id: &Address, accounts: &mut [AccountView]) -> ProgramResult {
    let caller = account(accounts, 0)?;
    let agreement_acc = account(accounts, 1)?;
    let vault = account(accounts, 2)?;
    let issuer_token = account(accounts, 3)?;
    let issuer = account(accounts, 4)?;
    let token_program = account(accounts, 5)?;
    require_signer(caller)?;
    if token_program.address() != &TOKEN_PROGRAM {
        return Err(fail(WRONG_PROGRAM));
    }
    let a = load_agreement(agreement_acc, program_id)?;
    if a[agreement::STATE] != STATE_FUNDED {
        return Err(fail(NOT_FUNDED));
    }
    let now = Clock::get()?.unix_timestamp;
    if now <= rd_i64(&a, agreement::DEADLINE) {
        return Err(fail(NOT_EXPIRED));
    }
    check_token_account(issuer_token, &rd32(&a, agreement::MINT), &rd32(&a, agreement::ISSUER))?;
    payout(program_id, agreement_acc, vault, issuer_token, issuer, &a, STATE_REFUNDED, OUTCOME_EXPIRED, &[0u8; 32], caller, now)?;
    log("proof-of-depth: expired, refunded to issuer");
    Ok(())
}

/// Devnet only. accounts: payer (s,w), test mint PDA (w), system_program, token_program
#[cfg(not(feature = "mainnet"))]
fn init_faucet(program_id: &Address, accounts: &mut [AccountView]) -> ProgramResult {
    let payer = account(accounts, 0)?;
    let mint = account(accounts, 1)?;
    let token_program = account(accounts, 3)?;
    require_signer(payer)?;
    if token_program.address() != &TOKEN_PROGRAM {
        return Err(fail(WRONG_PROGRAM));
    }
    let (mint_pda, bump) = Address::find_program_address(&[SEED_TEST_MINT], program_id);
    if mint.address() != &mint_pda {
        return Err(fail(INVALID_PDA));
    }
    let (authority, _) = Address::find_program_address(&[SEED_MINT_AUTHORITY], program_id);
    let bump_seed = [bump];
    let seeds = [Seed::from(SEED_TEST_MINT), Seed::from(&bump_seed)];
    create_pda(payer, mint, 82, &TOKEN_PROGRAM, &[Signer::from(&seeds)])?;
    InitializeMint2::new(mint, TEST_MINT_DECIMALS, &authority, None).invoke()
}

/// Devnet only. accounts: caller (s), test mint PDA (w), destination token account (w), mint authority PDA,
/// token_program
#[cfg(not(feature = "mainnet"))]
fn faucet(program_id: &Address, accounts: &mut [AccountView]) -> ProgramResult {
    let caller = account(accounts, 0)?;
    let mint = account(accounts, 1)?;
    let dest = account(accounts, 2)?;
    let authority = account(accounts, 3)?;
    let token_program = account(accounts, 4)?;
    require_signer(caller)?;
    if token_program.address() != &TOKEN_PROGRAM {
        return Err(fail(WRONG_PROGRAM));
    }
    let (mint_pda, _) = Address::find_program_address(&[SEED_TEST_MINT], program_id);
    let (auth_pda, auth_bump) = Address::find_program_address(&[SEED_MINT_AUTHORITY], program_id);
    if mint.address() != &mint_pda || authority.address() != &auth_pda {
        return Err(fail(INVALID_PDA));
    }
    let bump_seed = [auth_bump];
    let seeds = [Seed::from(SEED_MINT_AUTHORITY), Seed::from(&bump_seed)];
    MintTo::new(mint, dest, authority, FAUCET_AMOUNT).invoke_signed(&[Signer::from(&seeds)])?;
    log("proof-of-depth: faucet minted 1000 test USDC");
    Ok(())
}
