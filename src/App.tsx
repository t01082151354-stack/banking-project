import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import './App.css'
import {
  addDoc,
  collection,
  getDocs,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from './firebase'

type Company = {
  id: string
  name: string
  code: string
  manager: string
  createdAt?: Timestamp
}

type Account = {
  id: string
  companyId: string
  companyName: string
  bankName: string
  accountNumber: string
  holderName: string
  currency: string
  balance: number
  note: string
  updatedAt?: Timestamp
}

type Transaction = {
  id: string
  accountId: string
  companyId: string
  type: '입금' | '출금'
  amount: number
  description: string
  transactionDate: string
  createdAt?: Timestamp
}

type LoadState = 'idle' | 'loading' | 'success' | 'error'

const initialCompanyForm = {
  name: '',
  code: '',
  manager: '',
}

const initialAccountForm = {
  companyId: '',
  bankName: '',
  accountNumber: '',
  holderName: '',
  currency: 'KRW',
  balance: '',
  note: '',
}

const initialTransactionForm = {
  accountId: '',
  type: '입금' as '입금' | '출금',
  amount: '',
  description: '',
  transactionDate: new Date().toISOString().slice(0, 10),
}

function App() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])

  const [companyForm, setCompanyForm] = useState(initialCompanyForm)
  const [accountForm, setAccountForm] = useState(initialAccountForm)
  const [transactionForm, setTransactionForm] = useState(initialTransactionForm)

  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const resetNotice = () => {
    setErrorMessage('')
    setSuccessMessage('')
  }

  const fetchData = async () => {
    if (!db) {
      setLoadState('idle')
      return
    }

    try {
      setLoadState('loading')
      const [companySnapshot, accountSnapshot, transactionSnapshot] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'accounts')),
        getDocs(collection(db, 'transactions')),
      ])

      setCompanies(
        companySnapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Omit<Company, 'id'>) })),
      )
      setAccounts(
        accountSnapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Omit<Account, 'id'>) })),
      )
      setTransactions(
        transactionSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Transaction, 'id'>),
        })),
      )
      setLoadState('success')
    } catch (error) {
      console.error(error)
      setErrorMessage('Firebase 데이터를 불러오지 못했습니다. 설정값과 보안 규칙을 확인해주세요.')
      setLoadState('error')
    }
  }

  useEffect(() => {
    void fetchData()
  }, [])

  const companyMap = useMemo(
    () =>
      companies.reduce<Record<string, Company>>((acc, company) => {
        acc[company.id] = company
        return acc
      }, {}),
    [companies],
  )

  const accountMap = useMemo(
    () =>
      accounts.reduce<Record<string, Account>>((acc, account) => {
        acc[account.id] = account
        return acc
      }, {}),
    [accounts],
  )

  const totalBalance = useMemo(
    () => accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0),
    [accounts],
  )

  const companySummaries = useMemo(
    () =>
      companies.map((company) => ({
        ...company,
        accountCount: accounts.filter((account) => account.companyId === company.id).length,
        totalBalance: accounts
          .filter((account) => account.companyId === company.id)
          .reduce((sum, account) => sum + Number(account.balance || 0), 0),
      })),
    [accounts, companies],
  )

  const handleCompanySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    resetNotice()

    if (!db) {
      setErrorMessage('Firebase 설정이 완료되지 않아 저장할 수 없습니다.')
      return
    }

    try {
      await addDoc(collection(db, 'companies'), {
        ...companyForm,
        createdAt: serverTimestamp(),
      })
      setCompanyForm(initialCompanyForm)
      setSuccessMessage('계열사 정보가 저장되었습니다.')
      await fetchData()
    } catch (error) {
      console.error(error)
      setErrorMessage('계열사 저장 중 오류가 발생했습니다.')
    }
  }

  const handleAccountSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    resetNotice()

    if (!db) {
      setErrorMessage('Firebase 설정이 완료되지 않아 저장할 수 없습니다.')
      return
    }

    const selectedCompany = companyMap[accountForm.companyId]
    if (!selectedCompany) {
      setErrorMessage('계열사를 먼저 선택해주세요.')
      return
    }

    try {
      await addDoc(collection(db, 'accounts'), {
        companyId: accountForm.companyId,
        companyName: selectedCompany.name,
        bankName: accountForm.bankName,
        accountNumber: accountForm.accountNumber,
        holderName: accountForm.holderName,
        currency: accountForm.currency,
        balance: Number(accountForm.balance),
        note: accountForm.note,
        updatedAt: serverTimestamp(),
      })
      setAccountForm({ ...initialAccountForm, companyId: accountForm.companyId })
      setSuccessMessage('계좌 정보가 저장되었습니다.')
      await fetchData()
    } catch (error) {
      console.error(error)
      setErrorMessage('계좌 저장 중 오류가 발생했습니다.')
    }
  }

  const handleTransactionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    resetNotice()

    if (!db) {
      setErrorMessage('Firebase 설정이 완료되지 않아 저장할 수 없습니다.')
      return
    }

    const selectedAccount = accountMap[transactionForm.accountId]
    if (!selectedAccount) {
      setErrorMessage('거래를 등록할 계좌를 선택해주세요.')
      return
    }

    try {
      await addDoc(collection(db, 'transactions'), {
        accountId: transactionForm.accountId,
        companyId: selectedAccount.companyId,
        type: transactionForm.type,
        amount: Number(transactionForm.amount),
        description: transactionForm.description,
        transactionDate: transactionForm.transactionDate,
        createdAt: serverTimestamp(),
      })
      setTransactionForm({
        ...initialTransactionForm,
        accountId: transactionForm.accountId,
      })
      setSuccessMessage('거래 내역이 저장되었습니다.')
      await fetchData()
    } catch (error) {
      console.error(error)
      setErrorMessage('거래 내역 저장 중 오류가 발생했습니다.')
    }
  }

  return (
    <div className="app-shell">
      <header className="hero-section">
        <div>
          <p className="eyebrow">실데이터 입력형 · Firebase 저장</p>
          <h1>계열사 전체계좌 통합관리</h1>
          <p className="hero-copy">
            계열사, 계좌, 거래내역을 직접 입력하고 Firebase Firestore에 저장하는 한국어 웹앱입니다.
            가상 데이터는 사용하지 않으며, 현재 화면에는 Firebase에 저장된 실제 입력값만 표시됩니다.
          </p>
        </div>
        <div className="hero-card">
          <span>Firebase 연결 상태</span>
          <strong>{isFirebaseConfigured ? '설정 완료' : '설정 필요'}</strong>
          <p>
            {!isFirebaseConfigured
              ? 'src/firebase.ts와 .env.local에 Firebase 프로젝트 값을 입력하세요.'
              : '설정값이 감지되었습니다. Firestore 읽기/쓰기를 진행할 수 있습니다.'}
          </p>
        </div>
      </header>

      {(errorMessage || successMessage) && (
        <div className={`notice ${errorMessage ? 'error' : 'success'}`}>
          {errorMessage || successMessage}
        </div>
      )}

      <section className="stats-grid">
        <article className="stat-card">
          <span>등록 계열사</span>
          <strong>{companies.length}개</strong>
        </article>
        <article className="stat-card">
          <span>등록 계좌</span>
          <strong>{accounts.length}개</strong>
        </article>
        <article className="stat-card">
          <span>누적 거래건수</span>
          <strong>{transactions.length}건</strong>
        </article>
        <article className="stat-card emphasis">
          <span>전체 잔액 합계</span>
          <strong>{totalBalance.toLocaleString('ko-KR')}원</strong>
        </article>
      </section>

      <section className="panel-grid">
        <article className="panel">
          <div className="panel-header">
            <h2>계열사 등록</h2>
            <p>실제 운영 중인 계열사 정보를 직접 입력하세요.</p>
          </div>
          <form className="form-grid" onSubmit={handleCompanySubmit}>
            <label>
              계열사명
              <input
                required
                value={companyForm.name}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setCompanyForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="예: ABC홀딩스"
              />
            </label>
            <label>
              계열사 코드
              <input
                required
                value={companyForm.code}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setCompanyForm((prev) => ({ ...prev, code: event.target.value }))
                }
                placeholder="예: ABC001"
              />
            </label>
            <label>
              담당자
              <input
                required
                value={companyForm.manager}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setCompanyForm((prev) => ({ ...prev, manager: event.target.value }))
                }
                placeholder="예: 재무팀 홍길동"
              />
            </label>
            <button type="submit">계열사 저장</button>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <h2>계좌 등록</h2>
            <p>계열사별 계좌를 등록하고 초기 잔액을 저장합니다.</p>
          </div>
          <form className="form-grid" onSubmit={handleAccountSubmit}>
            <label>
              소속 계열사
              <select
                required
                value={accountForm.companyId}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  setAccountForm((prev) => ({ ...prev, companyId: event.target.value }))
                }
              >
                <option value="">계열사를 선택하세요</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              은행명
              <input
                required
                value={accountForm.bankName}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setAccountForm((prev) => ({ ...prev, bankName: event.target.value }))
                }
                placeholder="예: 국민은행"
              />
            </label>
            <label>
              계좌번호
              <input
                required
                value={accountForm.accountNumber}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setAccountForm((prev) => ({ ...prev, accountNumber: event.target.value }))
                }
                placeholder="예: 123-45-678901"
              />
            </label>
            <label>
              예금주
              <input
                required
                value={accountForm.holderName}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setAccountForm((prev) => ({ ...prev, holderName: event.target.value }))
                }
                placeholder="예: ABC홀딩스"
              />
            </label>
            <label>
              통화
              <select
                value={accountForm.currency}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  setAccountForm((prev) => ({ ...prev, currency: event.target.value }))
                }
              >
                <option value="KRW">KRW</option>
                <option value="USD">USD</option>
                <option value="JPY">JPY</option>
                <option value="EUR">EUR</option>
              </select>
            </label>
            <label>
              현재 잔액
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={accountForm.balance}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setAccountForm((prev) => ({ ...prev, balance: event.target.value }))
                }
                placeholder="실제 잔액 입력"
              />
            </label>
            <label className="full-width">
              메모
              <textarea
                rows={3}
                value={accountForm.note}
                onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                  setAccountForm((prev) => ({ ...prev, note: event.target.value }))
                }
                placeholder="계좌 용도, 자금 성격, 관리 주의사항 등을 입력"
              />
            </label>
            <button type="submit">계좌 저장</button>
          </form>
        </article>
      </section>

      <section className="panel-grid lower-grid">
        <article className="panel">
          <div className="panel-header">
            <h2>거래내역 입력</h2>
            <p>입금/출금 내역을 직접 입력하여 기록합니다.</p>
          </div>
          <form className="form-grid" onSubmit={handleTransactionSubmit}>
            <label>
              대상 계좌
              <select
                required
                value={transactionForm.accountId}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  setTransactionForm((prev) => ({ ...prev, accountId: event.target.value }))
                }
              >
                <option value="">계좌를 선택하세요</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.companyName} · {account.bankName} · {account.accountNumber}
                  </option>
                ))}
              </select>
            </label>
            <label>
              거래유형
              <select
                value={transactionForm.type}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  setTransactionForm((prev) => ({
                    ...prev,
                    type: event.target.value as '입금' | '출금',
                  }))
                }
              >
                <option value="입금">입금</option>
                <option value="출금">출금</option>
              </select>
            </label>
            <label>
              금액
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={transactionForm.amount}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setTransactionForm((prev) => ({ ...prev, amount: event.target.value }))
                }
                placeholder="실거래 금액"
              />
            </label>
            <label>
              거래일자
              <input
                required
                type="date"
                value={transactionForm.transactionDate}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setTransactionForm((prev) => ({
                    ...prev,
                    transactionDate: event.target.value,
                  }))
                }
              />
            </label>
            <label className="full-width">
              적요
              <input
                required
                value={transactionForm.description}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setTransactionForm((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                placeholder="예: 운영자금 이체, 급여 지급, 세금 납부"
              />
            </label>
            <button type="submit">거래 저장</button>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <h2>계열사별 요약</h2>
            <p>Firebase에 저장된 현재 계좌 기준 집계입니다.</p>
          </div>
          <div className="summary-list">
            {companySummaries.length === 0 ? (
              <div className="empty-box">아직 등록된 계열사가 없습니다.</div>
            ) : (
              companySummaries.map((company) => (
                <div key={company.id} className="summary-item">
                  <div>
                    <strong>{company.name}</strong>
                    <p>
                      코드 {company.code} · 담당 {company.manager}
                    </p>
                  </div>
                  <div className="summary-meta">
                    <span>계좌 {company.accountCount}개</span>
                    <strong>{company.totalBalance.toLocaleString('ko-KR')}원</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="table-grid">
        <article className="panel">
          <div className="panel-header">
            <h2>계좌 현황</h2>
            <p>실제 입력된 계좌 정보만 표시됩니다.</p>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>계열사</th>
                  <th>은행</th>
                  <th>계좌번호</th>
                  <th>예금주</th>
                  <th>통화</th>
                  <th>잔액</th>
                </tr>
              </thead>
              <tbody>
                {accounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-cell">
                      등록된 계좌가 없습니다.
                    </td>
                  </tr>
                ) : (
                  accounts.map((account) => (
                    <tr key={account.id}>
                      <td>{account.companyName}</td>
                      <td>{account.bankName}</td>
                      <td>{account.accountNumber}</td>
                      <td>{account.holderName}</td>
                      <td>{account.currency}</td>
                      <td>{Number(account.balance).toLocaleString('ko-KR')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panel-header">
            <h2>최근 거래내역</h2>
            <p>
              로딩 상태: {loadState === 'loading' ? '불러오는 중' : loadState === 'error' ? '오류' : '정상'}
            </p>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>거래일자</th>
                  <th>계열사</th>
                  <th>유형</th>
                  <th>금액</th>
                  <th>적요</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-cell">
                      등록된 거래내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  transactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{transaction.transactionDate}</td>
                      <td>{companyMap[transaction.companyId]?.name ?? '-'}</td>
                      <td>
                        <span className={`badge ${transaction.type === '입금' ? 'deposit' : 'withdraw'}`}>
                          {transaction.type}
                        </span>
                      </td>
                      <td>{Number(transaction.amount).toLocaleString('ko-KR')}원</td>
                      <td>{transaction.description}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  )
}

export default App
