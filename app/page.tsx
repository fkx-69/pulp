'use client'
import { useState, useRef, useEffect, CSSProperties } from 'react'
import dynamic from 'next/dynamic'
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  ShoppingBag,
  Plus,
  Minus,
  Rotate3d,
  RotateCcw,
  Move,
  Trash2,
  X,
  Menu,
  ZoomIn,
  ZoomOut,
  Sun,
} from 'lucide-react'
import products from './products.json'
import { Controller } from './controls'

const Viewer = dynamic(() => import('./Viewer'), { ssr: false })
const money = (n: number) => (n / 100).toFixed(2).replace('.', ',') + ' €'
const faq = [
  [
    'Vos jus contiennent-ils des sucres ajoutés ?',
    'Non, les jus Pulp! ne contiennent que les sucres naturellement présents dans les fruits. Chaque recette se compose d’un seul fruit pressé.',
  ],
  [
    'Comment conserver ma canette ?',
    'Conservez-la à l’abri de la chaleur et de la lumière. Placez-la au réfrigérateur avant de la déguster et consommez-la dès l’ouverture.',
  ],
  [
    'Les canettes sont-elles recyclables ?',
    'Oui, le corps et la languette sont en aluminium. Déposez la canette vide avec sa languette dans le bac de tri des emballages.',
  ],
  [
    'Puis-je commander plusieurs parfums ?',
    'Dans cette boutique de démonstration, vous pouvez composer votre panier avec les quatre parfums. Le panier est enregistré sur cet appareil. Aucun paiement ni envoi ne sera effectué.',
  ],
]
function Quantity({ n, change }: { n: number; change: (n: number) => void }) {
  return (
    <div className="quantity">
      <button aria-label="Diminuer la quantité" disabled={n <= 1} onClick={() => change(n - 1)}>
        <Minus size={18} />
      </button>
      <output>{n}</output>
      <button aria-label="Augmenter la quantité" disabled={n >= 99} onClick={() => change(n + 1)}>
        <Plus size={18} />
      </button>
    </div>
  )
}
function Spark({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      className={className}
      viewBox="0 0 46 56"
      fill="#fff7de"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinejoin="round"
    >
      <path d="M23 2Q26 24 44 27Q26 31 23 54Q20 31 2 27Q20 24 23 2Z" />
    </svg>
  )
}
function Rays({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      className={className}
      viewBox="0 0 70 70"
      fill="none"
      stroke="currentColor"
      strokeWidth="5"
      strokeLinecap="round"
    >
      <path d="M43 33Q32 17 23 10M31 45Q17 39 5 38M59 25L56 6" />
    </svg>
  )
}
function Logo() {
  return <a aria-label="Pulp!, accueil" className="logo" href="#jus" />
}
export default function Page() {
  const [index, setIndex] = useState(0)
  const [count, setCount] = useState(1)
  const [cart, setCart] = useState<number[]>(products.map(() => 0))
  const [menu, setMenu] = useState(false)
  const [ready, setReady] = useState(false)
  const [moving, refreshMode] = useState(false)
  const [control] = useState(() => new Controller())
  const setMoving = (v: boolean) => {
    control.moving = v
    refreshMode(v)
  }
  const region = useRef<HTMLElement>(null)
  const details = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const touch = useRef<HTMLDivElement>(null)
  const d = products[index]
  const total = cart.reduce((s, q, i) => s + q * products[i].price, 0)
  const units = cart.reduce((s, q) => s + q, 0)
  function select(i: number, dir?: number) {
    if (i === index) return
    control.direction = dir ?? Math.sign(i - index)
    control.reset()
    setCount(1)
    setIndex(i)
  }
  function update(i: number, n: number) {
    const next = cart.map((q, k) => (k === i ? Math.min(n, 99) : q))
    setCart(next)
    try {
      localStorage.setItem('pulpe-v1', JSON.stringify(next))
    } catch {}
  }
  function showCart() {
    setMenu(false)
    dialog.current?.showModal()
  }
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('pulpe-v1') || 'null')
      if (
        Array.isArray(saved) &&
        saved.length === products.length &&
        saved.every((n) => Number.isInteger(n) && n >= 0 && n <= 99)
      )
        setCart(saved)
    } catch {}
    const el = region.current!
    const area = touch.current!
    const stage = area.parentElement!
    const paper = details.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    function scroll() {
      // The model moves with eased progress, the boundary with the actual page.
      const rect = stage.getBoundingClientRect()
      const split = (paper.getBoundingClientRect().top - rect.top) / Math.max(rect.height, 1)
      control.boundary = Math.min(1, Math.max(0, split))
      control.reduced = reduced.matches
      const t = Math.max(0, Math.min(1, -el.getBoundingClientRect().top / (el.clientHeight / 2)))
      const mobile = matchMedia('(max-width: 820px)').matches
      const s = mobile
        ? reduced.matches
          ? 0
          : Math.min(0.24, t * 0.55)
        : reduced.matches
          ? Math.round(t)
          : t * t * (3 - 2 * t)
      control.scroll = s
      el.style.setProperty('--s', String(mobile ? 0 : s))
      el.toggleAttribute('data-hide-tools', s >= 1 / 18)
      el.toggleAttribute('data-hide-shop', s >= 0.48)
      el.toggleAttribute('data-hide-details', s <= 0.52)
    }
    function wheel(e: WheelEvent) {
      if (e.shiftKey || e.ctrlKey) {
        e.preventDefault()
        control.magnify(Math.exp(-0.005 * (e.deltaY || e.deltaX)))
      }
    }
    scroll()
    const resize = new ResizeObserver(scroll)
    resize.observe(el)
    resize.observe(stage)
    reduced.addEventListener('change', scroll)
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('resize', scroll)
    area.addEventListener('wheel', wheel, { passive: false })
    return () => {
      resize.disconnect()
      reduced.removeEventListener('change', scroll)
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('resize', scroll)
      area.removeEventListener('wheel', wheel)
    }
  }, [control])
  const theme = { '--pop': d.can, '--hue': [0, -18, -53, 38][index] + 'deg' } as CSSProperties
  return (
    <main style={theme}>
      <section id="jus" className="showcase" ref={region}>
        <div className="pin">
          <div className="stage">
            <img src="/art/splash.webp" alt="" className="splash" />
            {!ready && <div className="shadow placeholder-shadow" />}
            {!ready && <img className="poster" src={'/art/' + d.id + '.webp'} alt={d.name} />}
            <Viewer index={index} control={control} ready={setReady} />
            <div
              className={'touch' + (moving ? ' move' : '')}
              hidden={!ready}
              role="group"
              aria-label="Canette 3D. Flèches pour pivoter, Maj et flèches pour déplacer, plus ou moins pour zoomer, zéro pour réinitialiser."
              tabIndex={ready ? 0 : -1}
              ref={touch}
              onPointerDown={control.down}
              onPointerMove={control.move}
              onPointerUp={control.up}
              onPointerCancel={control.up}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={control.key}
            />
          </div>
        </div>
        <div className="hero">
          <header>
            <Logo />
            <nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
              <a className="active" href="#jus">
                Nos jus
                <svg
                  viewBox="0 0 74 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                >
                  <path d="M2 6Q34 0 72 5" />
                </svg>
              </a>
              <a href="#histoire">Notre histoire</a>
              <a href="#faq">FAQ</a>
            </nav>
            <button className="bag" onClick={showCart}>
              <ShoppingBag size={19} />
              Panier <span>{units}</span>
            </button>
            <button
              className="menu"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </header>
          <div className="copy">
            <div className="eyebrow">
              <Sun size={24} strokeWidth={2.5} />
              100 % pur jus <i />
              33 cl
            </div>
            <div key={d.id} className="intro" aria-live="polite">
              <h1
                aria-label={d.name}
                className={index === 2 ? 'long' : index === 1 || index === 3 ? 'medium' : ''}
              >
                {d.name.split(' ')[0]}
                <br />
                <span>{d.name.split(' ')[1]}</span>
              </h1>
              <p>{d.description}</p>
            </div>
            <div className="purchase">
              <Quantity n={count} change={setCount} />
              <button
                className="primary"
                onClick={() => {
                  update(index, cart[index] + count)
                  showCart()
                }}
              >
                Ajouter au panier <span>·</span> {money(d.price * count)}
              </button>
            </div>
          </div>
          <div className="scene-art" key={index} aria-hidden>
            <Spark className="spark a" />
            <Spark className="spark b" />
            <Spark className="spark c" />
            <Rays className="rays left" />
            <Rays className="rays right" />
          </div>
          <div className="flavors" role="group" aria-label="Choisir un parfum">
            {products.map((p, i) => (
              <button
                key={p.id}
                aria-pressed={index === i}
                aria-label={p.name}
                onClick={() => select(i)}
              >
                <img src={'/art/' + p.id + '.webp'} alt="" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          <div className="pager">
            <button
              className="circle"
              aria-label="Parfum précédent"
              onClick={() => select((index + 3) % 4, -1)}
            >
              <ArrowLeft />
            </button>
            <button
              className="circle"
              aria-label="Parfum suivant"
              onClick={() => select((index + 1) % 4, 1)}
            >
              <ArrowRight />
            </button>
            <div className="counter">
              0{index + 1}
              <div>
                <i style={{ width: (index + 1) * 25 + '%' }} />
              </div>
              04
            </div>
          </div>
          <div className="tools" hidden={!ready}>
            <button
              className="how"
              aria-label={moving ? 'Mode rotation' : 'Mode déplacement'}
              title={moving ? 'Activer la rotation' : 'Activer le déplacement'}
              onClick={() => {
                setMoving(!moving)
              }}
            >
              {moving ? <Move /> : <Rotate3d />} Glisser pour {moving ? 'déplacer' : 'pivoter'}
            </button>
            <button
              title="Zoom arrière"
              aria-label="Zoom arrière"
              onClick={() => control.magnify(0.84)}
            >
              <ZoomOut />
            </button>
            <button
              title="Zoom avant"
              aria-label="Zoom avant"
              onClick={() => control.magnify(1 / 0.84)}
            >
              <ZoomIn />
            </button>
            <button
              title="Réinitialiser la vue"
              aria-label="Réinitialiser la vue"
              onClick={() => {
                control.reset()
                setMoving(false)
              }}
            >
              <RotateCcw />
            </button>
          </div>
          <a className="down" href="#details" aria-label="Découvrir les détails">
            <ArrowDown size={25} />
          </a>
        </div>
        <section id="details" className="details" ref={details}>
          <div>
            <div className="eyebrow">Dans la canette</div>
            <h2>{d.name}</h2>
            <p>
              {d.note}. Un seul fruit, sans sucres ajoutés, sans colorants et sans conservateurs.
            </p>
            <dl>
              <div>
                <dt>Composition</dt>
                <dd>{d.ingredients}</dd>
              </div>
              <div>
                <dt>Énergie pour 100 ml</dt>
                <dd>{d.energy} kcal</dd>
              </div>
              <div>
                <dt>Dont sucres pour 100 ml</dt>
                <dd>{d.sugars} g</dd>
              </div>
              <div>
                <dt>Contenance</dt>
                <dd>33 cl</dd>
              </div>
            </dl>
            <a className="primary" href="#jus">
              <ArrowUp size={19} /> Choisir mon jus
            </a>
          </div>
        </section>
      </section>
      <section id="histoire" className="story">
        <div className="friends">
          {products.map((p) => (
            <img key={p.id} src={'/art/' + p.id + '.svg'} alt="" />
          ))}
        </div>
        <div className="eyebrow">Notre histoire</div>
        <h2>Le goût des étés.</h2>
        <p>
          Tout a commencé avec une cagette de pêches trop mûres pour le marché et parfaites pour le
          pressoir. Ce premier jus, on l’a partagé entre amis, à l’ombre des arbres du verger.
        </p>
        <p>
          Depuis, on met nos fruits préférés en canette, un seul par recette, pour retrouver le goût
          de cet été partout où l’on va.
        </p>
        <a href="#jus" className="primary">
          Explorer les jus <ArrowUp size={18} />
        </a>
      </section>
      <section id="faq" className="faq">
        <h2>Vos questions</h2>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <Logo />
        <small>© Pulp! 2026 · Boutique fictive</small>
        <a href="#jus" className="circle" aria-label="Haut de page">
          <ArrowUp />
        </a>
      </footer>
      <dialog
        ref={dialog}
        aria-label="Votre panier"
        onClick={(e) => {
          if (e.currentTarget === e.target) dialog.current?.close()
        }}
      >
        <div className="drawer">
          <div className="row">
            <h2>Panier ({units})</h2>
            <button
              aria-label="Fermer le panier"
              className="circle"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {units === 0 ? (
            <p>Votre panier est vide.</p>
          ) : (
            <div className="items">
              {cart.map(
                (q, i) =>
                  q > 0 && (
                    <div className="item" key={i}>
                      <div style={{ background: products[i].can }}>
                        <img src={'/art/' + products[i].id + '.webp'} alt="" />
                      </div>
                      <div>
                        <strong>{products[i].name}</strong>
                        <p>33 cl · {money(products[i].price)}</p>
                        <Quantity n={q} change={(n) => update(i, n)} />
                      </div>
                      <div>
                        <b>{money(q * products[i].price)}</b>
                        <button
                          aria-label={'Supprimer ' + products[i].name}
                          onClick={() => update(i, 0)}
                        >
                          <Trash2 size={19} />
                        </button>
                      </div>
                    </div>
                  ),
              )}
            </div>
          )}
          <div className="summary">
            {units > 0 && (
              <>
                <div className="row">
                  <b>Total</b>
                  <b>{money(total)}</b>
                </div>
                <p>Boutique de démonstration · Aucun paiement</p>
              </>
            )}
            <button className="primary" onClick={() => dialog.current?.close()}>
              Continuer mes achats <ArrowRight size={20} />
            </button>
          </div>
        </div>
      </dialog>
    </main>
  )
}
