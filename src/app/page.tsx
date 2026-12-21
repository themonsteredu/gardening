import Image from "next/image";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { PROJECT_FLOW } from "@/data/demo-project";
import schoolGarden from "./images/school-garden.png";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <div className="site-shell landing-page">
      <AppHeader current="home" />

      <main>
        <section className="hero-section">
          <div className={`hero-copy ${styles.intro}`}>
            <p className="eyebrow">MOAKIT SCHOOL+　·　플로리스트</p>
            <h1>
              AI로 공간을 설계하고,
              <br />
              <em>우리 학교에 자연을 더하다</em>
            </h1>
            <p className="hero-description">
              <span>학교를 둘러보고 나무와 꽃을 심을 곳을 골라요.</span>
              <span>내가 만든 정원을 작은 유리병에 담아 보세요.</span>
            </p>
            <div className="hero-actions">
              <Link className="button button--primary button--large" href="/join">
                수업 코드로 시작하기
                <span aria-hidden="true">→</span>
              </Link>
              <Link className="button button--quiet button--large" href="/teacher">
                교사 수업 준비
              </Link>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",columnGap:24,color:"#265643",fontWeight:600}}>
              <Link href="/preview/team-garden" style={{display:"inline-flex",alignItems:"center",minHeight:44,textDecoration:"underline",textUnderlineOffset:5}}>정원 산책 · 모둠 영상 만들기　→</Link>
              <Link href="/student/bongsun-tour" style={{display:"inline-flex",alignItems:"center",minHeight:44,textDecoration:"underline",textUnderlineOffset:5}}>봉선중학교 360° 둘러보기　→</Link>
              <Link href="/preview/teams" style={{display:"inline-flex",alignItems:"center",minHeight:44,textDecoration:"underline",textUnderlineOffset:5}}>모둠별 정원 비교 예시　→</Link>
            </div>
            <dl className="hero-facts">
              <div>
                <dt>01</dt>
                <dd>실제 학교 공간</dd>
              </div>
              <div>
                <dt>02</dt>
                <dd>화단에 식물 배치</dd>
              </div>
              <div>
                <dt>03</dt>
                <dd>실제 재료 제작</dd>
              </div>
            </dl>
          </div>

          <div className="hero-visual">
            <div className="visual-caption visual-caption--top">
              <span className="caption-index">SITE 01</span>
              <strong>우리가 만드는 학교 정원</strong>
            </div>
            <div className={styles.photo}>
              <Image
                src={schoolGarden}
                alt="학교 건물 앞에 나무와 꽃, 벤치와 산책길이 어우러진 쉼정원"
                fill
                preload
                placeholder="blur"
                sizes="(max-width: 700px) 92vw, (max-width: 1100px) 780px, (max-width: 1450px) 46vw, 650px"
                className={styles.photoImage}
              />
            </div>
            <div className="visual-caption visual-caption--bottom">
              <div>
                <small>오늘의 프로젝트</small>
                <strong>학교 정원 설계</strong>
              </div>
              <span className="status-dot">설계 예시</span>
            </div>
          </div>
        </section>

        <section className="journey-section" aria-labelledby="journey-title">
          <div className="section-heading">
            <p className="eyebrow">PROJECT JOURNEY</p>
            <h2 id="journey-title">한 공간을 보고, 생각하고, 실제로 만듭니다.</h2>
          </div>
          <div className="journey-grid">
            {PROJECT_FLOW.map((flow, index) => (
              <article className="journey-panel" key={flow.part}>
                <div className="journey-panel__number">0{index + 1}</div>
                <div>
                  <p>{flow.part}</p>
                  <h3>{flow.title}</h3>
                  <span>{flow.description}</span>
                  <ol>
                    {flow.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <p>GARDENING CAREER LAB</p>
        <span>같은 공간도 목적과 생각에 따라 다른 설계가 됩니다.</span>
      </footer>
    </div>
  );
}


